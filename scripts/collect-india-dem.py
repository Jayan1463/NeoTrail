#!/usr/bin/env python3
"""Collect public Copernicus GeoTIFFs; no credentials or paid API required."""
import argparse
import concurrent.futures
import datetime
import hashlib
import json
import re
import shutil
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'datasets/dem/india'
GIB = 1024 ** 3
TILE_RE = re.compile(r'Copernicus_DSM_COG_\d+_N(\d+)_00_E(\d+)_00_DEM$')


def fetch(url, method='GET', headers=None):
    for attempt in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, method=method, headers=headers or {}), timeout=90)
        except urllib.error.HTTPError as error:
            if error.code in (403, 404):
                raise
            if attempt == 3:
                raise
        except (OSError, TimeoutError):
            if attempt == 3:
                raise
        time.sleep(2 ** attempt)


def write_json(path, value):
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(value, indent=2) + '\n')
    temp.replace(path)


def inventory():
    BASE.mkdir(parents=True, exist_ok=True)
    regions = json.loads((BASE / 'hill-regions.json').read_text())
    entries = []
    unavailable = []
    for metres in (30, 90):
        url = f'https://copernicus-dem-{metres}m.s3.amazonaws.com/tileList.txt'
        with fetch(url) as response:
            names = response.read().decode().splitlines()
        (BASE / f'public-tiles-{metres}m.txt').write_text('\n'.join(names) + '\n')
        available = set()
        for name in names:
            match = TILE_RE.fullmatch(name.strip())
            if not match:
                continue
            lat, lon = map(int, match.groups())
            available.add((lat, lon))
            packs = [key for key, (south, west, north, east) in regions.items()
                     if south <= lat < north and west <= lon < east]
            wanted = bool(packs) if metres == 30 else 6 <= lat < 38 and 68 <= lon < 98
            if wanted:
                entries.append({
                    'id': name, 'resolutionMeters': metres,
                    'bounds': {'south': lat, 'west': lon, 'north': lat + 1, 'east': lon + 1},
                    'regions': packs if metres == 30 else ['india-extended-coverage'],
                    'url': f'https://copernicus-dem-{metres}m.s3.amazonaws.com/{name}/{name}.tif',
                    'file': f'copernicus-{metres}m/{name}.tif',
                })
        if metres == 30:
            for key, (south, west, north, east) in regions.items():
                for lat in range(south, north):
                    for lon in range(west, east):
                        if (lat, lon) not in available:
                            unavailable.append({'region': key, 'latitude': lat, 'longitude': lon, 'resolutionMeters': metres})
    def inspect(entry):
        with fetch(entry['url'], method='HEAD') as response:
            entry.update(bytes=int(response.headers['Content-Length']),
                         etag=response.headers.get('ETag', '').strip('"'),
                         lastModified=response.headers.get('Last-Modified'))
        return entry
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        inspected = list(pool.map(inspect, entries))
    inspected.sort(key=lambda e: (e['resolutionMeters'], e['id']))
    result = {
        'createdAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'source': 'Copernicus DEM 2021 release / AWS Open Data / Sinergise',
        'sourceDocumentation': 'https://registry.opendata.aws/copernicus-dem/',
        'license': 'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
        'verticalDatum': 'EGM2008 orthometric heights in metres',
        'nationwideExtent': {'south': 6, 'west': 68, 'north': 38, 'east': 98},
        'coverageNote': 'Extended geographic envelope includes neighbouring border areas. Ocean-only cells have no public tile. Hill packs are named regional rectangles, not complete coverage of each mountain range. No political boundary interpretation is implied.',
        'unavailableHillTiles': unavailable,
        'totalBytes': sum(e['bytes'] for e in inspected),
        'tiles': inspected,
    }
    write_json(BASE / 'manifest.json', result)
    return result


def check_file(path, entry):
    if not path.exists() or path.stat().st_size != entry['bytes']:
        return None
    sha, md5 = hashlib.sha256(), hashlib.md5()
    with path.open('rb') as stream:
        signature = stream.read(4)
        if signature not in (b'II*\x00', b'MM\x00*', b'II+\x00', b'MM\x00+'):
            raise ValueError(f'Not a TIFF: {path}')
        sha.update(signature)
        md5.update(signature)
        while chunk := stream.read(1024 * 1024):
            sha.update(chunk)
            md5.update(chunk)
    etag = entry.get('etag', '')
    if re.fullmatch(r'[a-fA-F0-9]{32}', etag) and md5.hexdigest() != etag.lower():
        raise ValueError(f'Source checksum mismatch: {path}')
    return {'sha256': sha.hexdigest(), 'bytes': path.stat().st_size, 'sourceEtag': etag}


def collect(manifest, destination, workers, reserve):
    destination.mkdir(parents=True, exist_ok=True)
    report_path = destination / 'download-report.json'
    report = json.loads(report_path.read_text()) if report_path.exists() else {'verified': {}, 'failed': {}}
    remaining = sum(max(0, e['bytes'] - ((destination / e['file']).stat().st_size
                    if (destination / e['file']).exists() else 0)) for e in manifest['tiles'])
    free = shutil.disk_usage(destination).free
    print(f"Collection: {len(manifest['tiles'])} tiles, {manifest['totalBytes'] / GIB:.2f} GiB; remaining {remaining / GIB:.2f} GiB; free {free / GIB:.2f} GiB", flush=True)
    if free < remaining + reserve * GIB:
        raise RuntimeError(f'Download would leave less than {reserve:g} GiB free. Choose a larger destination with --destination; no tiles were downloaded.')
    lock = threading.Lock()
    def download(entry):
        path = destination / entry['file']
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            verified = check_file(path, entry)
            if not verified:
                part = path.with_suffix('.tif.part')
                for attempt in range(4):
                    try:
                        start = part.stat().st_size if part.exists() else 0
                        if start == entry['bytes']:
                            verified = check_file(part, entry)
                            break
                        if start > entry['bytes']:
                            part.unlink()
                            start = 0
                        with fetch(entry['url'], headers={'Range': f'bytes={start}-'} if start else {}) as response:
                            append = start > 0 and response.status == 206
                            if append and not response.headers.get('Content-Range', '').startswith(f'bytes {start}-'):
                                raise ValueError('Invalid resume range')
                            with part.open('ab' if append else 'wb') as stream:
                                while chunk := response.read(1024 * 1024):
                                    stream.write(chunk)
                        verified = check_file(part, entry)
                        if not verified:
                            raise ValueError('Incomplete download')
                        break
                    except Exception:
                        if attempt == 3:
                            raise
                        if part.exists() and part.stat().st_size == entry['bytes']:
                            part.unlink()
                        time.sleep(2 ** attempt)
                if not verified:
                    raise ValueError('Verification did not complete')
                part.replace(path)
            with lock:
                report['verified'][entry['file']] = verified
                report['failed'].pop(entry['file'], None)
                write_json(report_path, report)
                print(f"Verified {len(report['verified'])}/{len(manifest['tiles'])}: {entry['id']}", flush=True)
        except Exception as error:
            with lock:
                report['failed'][entry['file']] = str(error)
                write_json(report_path, report)
                print(f"FAILED {entry['id']}: {error}", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(download, manifest['tiles']))
    if report['failed']:
        raise RuntimeError(f"{len(report['failed'])} tiles failed. Rerun to resume.")
    print(f"Complete: {len(report['verified'])} verified tiles in {destination}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory-only', action='store_true')
    parser.add_argument('--refresh', action='store_true')
    parser.add_argument('--destination', type=Path, default=BASE)
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('--reserve-gib', type=float, default=4)
    args = parser.parse_args()
    manifest_path = BASE / 'manifest.json'
    manifest = inventory() if args.refresh or not manifest_path.exists() else json.loads(manifest_path.read_text())
    for resolution in (30, 90):
        tiles = [e for e in manifest['tiles'] if e['resolutionMeters'] == resolution]
        print(f"{resolution} m: {len(tiles)} tiles, {sum(e['bytes'] for e in tiles) / GIB:.2f} GiB", flush=True)
    print(f"Unavailable hill tiles: {len(manifest['unavailableHillTiles'])}", flush=True)
    if not args.inventory_only:
        collect(manifest, args.destination.resolve(), max(1, min(args.workers, 8)), args.reserve_gib)


if __name__ == '__main__':
    main()
