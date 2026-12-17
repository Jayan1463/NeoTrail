# India elevation collection

This collection uses the free public Copernicus DEM Cloud Optimized GeoTIFFs. No API key or AWS account is needed.

The selected collection contains **772 tiles / 6,339,344,819 bytes (5.90 GiB)**:

- **79 GLO-30 tiles**: approximately 30 m latitude spacing, 3.05 GiB, across 17 named hill-area rectangles.
- **693 GLO-90 tiles**: approximately 90 m latitude spacing, 2.85 GiB, over the extended India geographic envelope 6–38°N / 68–98°E. This includes island areas and neighbouring border regions. Ocean-only cells have no tile. This rectangle is a data-selection envelope, not a political boundary.

The detailed per-tile URLs, sizes, bounds, source ETags and modification times are in [manifest.json](manifest.json). The hill rectangles are listed as `[south, west, north, east]` in [hill-regions.json](hill-regions.json). These are regional packs; they do not claim to cover every hill in each mountain range.

Hill areas: Ladakh, Kashmir, Himachal, Uttarakhand, Sikkim/Darjeeling, Arunachal, Meghalaya, Nagaland/Manipur, Mizoram, northern/central/southern Western Ghats, Nilgiris, Eastern Ghats, Aravalli, Satpura and Vindhya. Tiles shared by multiple packs are downloaded only once. All 79 requested hill tiles were present in the public source inventory.

## Download and verify

From the project root:

```sh
python3 scripts/collect-india-dem.py --inventory-only
python3 scripts/collect-india-dem.py --workers 8
node scripts/verify-india-dem.mjs
```

The collector checks available space before starting and reserves 4 GiB. Interrupted downloads resume from `.tif.part` files. Completed files are checked against their advertised length, TIFF signature and source MD5 ETag when applicable; SHA-256 checksums are recorded in `download-report.json`. A failed download remains recorded and does not count as verified. Rerun the collector to retry. The raster verifier additionally decodes samples and checks dimensions, georeferencing and sample ranges for every completed tile; `raster-validation.json` reports whether the collection is complete.

For another disk, use `--destination /absolute/path/to/terrain`. The manifest stays here; downloaded TIFFs and reports go to that destination. `--refresh --inventory-only` refreshes the public inventory.

Bulk TIFF directories are excluded from Git and the app bundle. This collection is stored on the Mac. NeoTrail's existing online route downloads separately request 30 m DEM windows plus ESA land cover and cache those route regions on the phone. This bulk collection does not automatically replace the phone's terrain cache.

## Dataset properties and use

- Source: Copernicus DEM 2021 release distributed by Sinergise through AWS Open Data.
- Horizontal coordinates: WGS84 / EPSG:4326; source pixel-center registration is retained.
- Heights: metres, EGM2008 orthometric datum.
- 30 m tiles: 3,600 × 3,600 samples in this latitude range.
- 90 m tiles: 1,200 × 1,200 samples in this latitude range.
- A digital **surface** model includes canopy and structures. 90 m supports regional overview; 30 m provides finer terrain costs. Neither resolves narrow trails or small obstacles. Land cover and access restrictions are separate inputs.
- Source floating-point elevations are preserved; no upsampling is presented as higher-resolution terrain.

Sources and licence:

- [AWS Open Data registry, access and licence links](https://registry.opendata.aws/copernicus-dem/)
- [Source tile conventions and registration](https://copernicus-dem-90m.s3.amazonaws.com/readme.html)
- [Copernicus DEM collection and licence](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)

> © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

Copernicus Digital Elevation Model (DEM) was accessed on 2026-12-13 from the AWS Open Data registry. Refer to the linked Copernicus licence for its complete attribution and redistribution terms.

## Free online access

**For terrain routing:** use the public Copernicus COG files in the manifest. HTTP byte-range requests let NeoTrail read only the needed raster windows. No API key is needed. An elevation grid, rather than a few height lookups, supplies the neighbouring cells needed for A* and Dijkstra.

**For point heights or elevation profiles:** [OpenTopoData](https://www.opentopodata.org/) offers a public API. Its published limits checked on 2026-12-13 are 100 coordinates per request, one request per second, and 1,000 requests per day. A live two-point SRTM30m request for Nanda Devi and Anamudi coordinates returned `status: OK` without a key during collection.

```sh
curl 'https://api.opentopodata.org/v1/srtm30m?locations=30.3753,79.9700%7C10.1699,77.0606'
```

This example returns sampled grid elevations, not surveyed summit heights. Free public API limits may change; check the provider before increasing traffic.

## Validation snapshot

The [13 December 2026 raster report](raster-validation.json) covers 178 of 772 expected tiles. None of those 178 checks failed. The [download report](download-report.json) records file checks separately. Full raster validation remains unconfirmed.
