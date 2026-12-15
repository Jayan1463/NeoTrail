import type { DEMDatasetHeader } from "../../types/dem";
import type { LatLngPoint } from "../../types/trail";
import { DemService } from "./demService";
import { mergeWorldCoverClasses } from "../import/worldCover";
const pad = (value: number, length: number) =>
  String(Math.abs(value)).padStart(length, "0");
export function copernicusTileUrl(latitude: number, longitude: number) {
  const id = `Copernicus_DSM_COG_10_${latitude < 0 ? "S" : "N"}${pad(latitude, 2)}_00_${longitude < 0 ? "W" : "E"}${pad(longitude, 3)}_00_DEM`;
  return `https://copernicus-dem-30m.s3.amazonaws.com/${id}/${id}.tif`;
}
export function worldCoverTileUrl(latitude: number, longitude: number) {
  return `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${latitude < 0 ? "S" : "N"}${pad(latitude, 2)}${longitude < 0 ? "W" : "E"}${pad(longitude, 3)}_Map.tif`;
}
export function corridorHeader(
  source: LatLngPoint,
  destination: LatLngPoint,
): DEMDatasetHeader {
  const calc = new DemService(),
    distance = calc.calculateDistanceMeters(source, destination);
  if (
    ![source, destination].every(
      (p) =>
        Number.isFinite(p.latitude) &&
        Number.isFinite(p.longitude) &&
        Math.abs(p.latitude) <= 80 &&
        Math.abs(p.longitude) <= 180,
    ) ||
    distance < 20 ||
    distance > 50000 ||
    Math.abs(source.longitude - destination.longitude) > 180
  )
    throw new Error(
      "Regional downloads support endpoints 20 m–50 km apart, below 80° latitude, without crossing the date line. Import coverage for longer routes.",
    );
  const margin = Math.min(3000, Math.max(800, distance * 0.3)),
    dy = 1 / 3600,
    latMargin = margin / 111320,
    lonMargin =
      latMargin / Math.max(0.15, Math.cos((source.latitude * Math.PI) / 180));
  const minRow = Math.floor(
      (Math.min(source.latitude, destination.latitude) - latMargin) / dy,
    ),
    maxRow = Math.ceil(
      (Math.max(source.latitude, destination.latitude) + latMargin) / dy,
    ),
    minCol = Math.floor(
      (Math.min(source.longitude, destination.longitude) - lonMargin) / dy,
    ),
    maxCol = Math.ceil(
      (Math.max(source.longitude, destination.longitude) + lonMargin) / dy,
    );
  const stride = Math.max(
      1,
      Math.ceil(Math.max(maxRow - minRow, maxCol - minCol) / 650),
    ),
    rows = Math.ceil((maxRow - minRow) / stride) + 1,
    cols = Math.ceil((maxCol - minCol) / stride) + 1;
  const minLat = (maxRow - (rows - 1) * stride) * dy,
    maxLat = maxRow * dy,
    minLon = minCol * dy,
    maxLon = (minCol + (cols - 1) * stride) * dy;
  if (minLon < -180 || maxLon > 180)
    throw new Error("Regional download cannot cross the date line.");
  return {
    dataset: "Copernicus GLO-30 regional download",
    source: "Copernicus DEM 2021 / AWS Open Data",
    crs: "EPSG:4326",
    bounds: { minLat, maxLat, minLon, maxLon },
    dimensions: { rows, cols },
    resolutionMeters: stride * dy * 111320,
    verticalAccuracyMeters: 4,
    nodataValue: -9999,
    elevations: [],
  };
}
async function sampleRaster(
  header: DEMDatasetHeader,
  kind: "elevation" | "cover",
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const { fromUrl } = await import("geotiff"),
    grid = new DemService(header),
    { rows, cols } = header.dimensions,
    result = Array.from({ length: rows }, () =>
      Array(cols).fill(kind === "cover" ? 0 : -9999),
    );
  const groups = new Map<
      string,
      {
        latitude: number;
        longitude: number;
        rows: Set<number>;
        cols: Set<number>;
      }
    >(),
    tileSize = kind === "cover" ? 3 : 1;
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const p = grid.gridCellToCoordinate(row, col),
        latitude = Math.floor((p.latitude - 1e-10) / tileSize) * tileSize,
        longitude = Math.floor(p.longitude / tileSize) * tileSize,
        key = `${latitude}:${longitude}`;
      let group = groups.get(key);
      if (!group) {
        group = { latitude, longitude, rows: new Set(), cols: new Set() };
        groups.set(key, group);
      }
      group.rows.add(row);
      group.cols.add(col);
    }
  if (groups.size > 9)
    throw new Error(
      "Requested raster mosaic is too large. Choose closer endpoints.",
    );
  for (const group of groups.values()) {
    if (signal.aborted) throw new Error("Terrain download cancelled.");
    progress(
      `Downloading ${kind === "cover" ? "forest and water cover" : "Copernicus elevation"} ${group.latitude}°, ${group.longitude}°…`,
    );
    const remoteOptions = {
      blockSize: 65536,
      cacheSize: 100,
      allowFullFile: false,
    };
    const tiff = await fromUrl(
      kind === "cover"
        ? worldCoverTileUrl(group.latitude, group.longitude)
        : copernicusTileUrl(group.latitude, group.longitude),
      remoteOptions,
      signal,
    );
    try {
      const image = await tiff.getImage(),
        keys = image.getGeoKeys(),
        [ox, oy] = image.getOrigin(),
        [dx, dy] = image.getResolution(),
        width = image.getWidth(),
        height = image.getHeight(),
        nodata = image.getGDALNoData();
      if (keys?.GeographicTypeGeoKey !== 4326 || !(dx > 0 && dy < 0))
        throw new Error("Remote raster is not a north-up WGS84 grid.");
      const rr = [...group.rows].sort((a, b) => a - b),
        cc = [...group.cols].sort((a, b) => a - b);
      const pixel = (row: number, col: number) => {
        const p = grid.gridCellToCoordinate(row, col);
        return {
          x: Math.max(
            0,
            Math.min(
              width - 1,
              kind === "cover"
                ? Math.floor((p.longitude - ox) / dx)
                : Math.round((p.longitude - ox) / dx),
            ),
          ),
          y: Math.max(
            0,
            Math.min(
              height - 1,
              kind === "cover"
                ? Math.floor((p.latitude - oy) / dy)
                : Math.round((p.latitude - oy) / dy),
            ),
          ),
        };
      };
      for (let offset = 0; offset < rr.length; offset += 32) {
        if (signal.aborted) throw new Error("Terrain download cancelled.");
        const batch = rr.slice(offset, offset + 32),
          first = pixel(batch[0], cc[0]),
          last = pixel(batch.at(-1)!, cc.at(-1)!),
          x0 = Math.min(first.x, last.x),
          y0 = Math.min(first.y, last.y),
          x1 = Math.max(first.x, last.x) + 1,
          y1 = Math.max(first.y, last.y) + 1;
        const values = await image.readRasters({
          samples: [0],
          interleave: true,
          window: [x0, y0, x1, y1],
          signal,
        });
        for (const row of batch)
          for (const col of cc) {
            const { x, y } = pixel(row, col),
              value = Number(values[(y - y0) * (x1 - x0) + x - x0]);
            result[row][col] =
              Number.isFinite(value) && value !== nodata
                ? value
                : kind === "cover"
                  ? 0
                  : -9999;
          }
      }
    } finally {
      await tiff.close();
    }
  }
  return result;
}
export async function fetchRasterTerrain(
  source: LatLngPoint,
  destination: LatLngPoint,
  progress: (message: string) => void,
  parent?: AbortSignal,
) {
  const controller = new AbortController(),
    abort = () => controller.abort();
  parent?.addEventListener("abort", abort, { once: true });
  if (parent?.aborted) controller.abort();
  const timer = setTimeout(abort, 120000);
  try {
    const header = corridorHeader(source, destination);
    header.elevations = await sampleRaster(
      header,
      "elevation",
      controller.signal,
      progress,
    );
    if (header.elevations.every((row) => row.every((v) => v === -9999)))
      throw new Error("No elevation coverage was returned.");
    const cover = await sampleRaster(
        header,
        "cover",
        controller.signal,
        progress,
      ),
      rows = header.dimensions.rows,
      cols = header.dimensions.cols;
    const overlays = mergeWorldCoverClasses(header, [], (lat, lon) => {
      const r = Math.round(
          ((header.bounds.maxLat - lat) /
            (header.bounds.maxLat - header.bounds.minLat)) *
            (rows - 1),
        ),
        c = Math.round(
          ((lon - header.bounds.minLon) /
            (header.bounds.maxLon - header.bounds.minLon)) *
            (cols - 1),
        );
      return cover[r]?.[c] ?? null;
    });
    return {
      dem: header,
      overlays,
      source:
        "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
    };
  } catch (error) {
    if (parent?.aborted) throw new Error("Terrain download cancelled.");
    if (controller.signal.aborted)
      throw new Error("Terrain download timed out. Try a smaller area.");
    throw new Error(
      `Terrain download failed: ${error instanceof Error ? error.message : "provider unavailable"}. Check your connection or import regional data.`,
    );
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener("abort", abort);
  }
}
