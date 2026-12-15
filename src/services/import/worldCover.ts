import type { DEMDatasetHeader } from "../../types/dem";
import type { TerrainCellOverlay } from "../routing/offTrailRoutingEngine";
import { DemService } from "../dem/demService";
import { MAX_IMPORT_BYTES, validateDem } from "./dataImport";

// WorldCover 2021 v200 class codes. Costs are TrailGuard planning heuristics,
// not ESA measurements of walkability or legal access.
export const WORLD_COVER_COSTS: Record<
  number,
  { multiplier?: number; blocked?: boolean }
> = {
  10: { multiplier: 2 }, // trees
  20: { multiplier: 2 }, // shrubland
  30: { multiplier: 1 }, // grassland
  40: { multiplier: 1.5 }, // cropland
  50: { multiplier: 2 }, // built-up
  60: { multiplier: 1.3 }, // bare / sparse vegetation
  70: { multiplier: 4 }, // snow / ice
  80: { blocked: true }, // permanent water
  90: { multiplier: 3 }, // herbaceous wetland
  95: { multiplier: 3 }, // mangroves
  100: { multiplier: 2 }, // moss / lichen
};

export function mergeWorldCoverClasses(
  dem: DEMDatasetHeader,
  existing: TerrainCellOverlay[],
  classAt: (latitude: number, longitude: number) => number | null,
): TerrainCellOverlay[] {
  validateDem(dem);
  const grid = new DemService(dem);
  const { rows, cols } = dem.dimensions;
  const merged = new Map<string, TerrainCellOverlay>();
  for (const item of existing)
    merged.set(`${item.row}:${item.col}`, { ...item });
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const point = grid.gridCellToCoordinate(row, col);
      const landCoverClass = classAt(point.latitude, point.longitude) ?? 0;
      const rule = WORLD_COVER_COSTS[landCoverClass];
      const key = `${row}:${col}`;
      const previous = merged.get(key) ?? { row, col };
      merged.set(key, {
        ...previous,
        blocked: previous.blocked || rule?.blocked || !rule || undefined,
        landCoverClass,
        landCoverMultiplier: Math.max(
          rule?.multiplier ?? 1,
          previous.landCoverMultiplier ?? 1,
        ),
        confidence: previous.confidence ?? 0.65,
      });
    }
  return [...merged.values()];
}

export async function importWorldCoverGeoTiff(
  buffer: ArrayBuffer,
  dem: DEMDatasetHeader,
  existing: TerrainCellOverlay[] = [],
): Promise<TerrainCellOverlay[]> {
  if (buffer.byteLength > MAX_IMPORT_BYTES)
    throw new Error(
      "WorldCover GeoTIFF exceeds 32 MB. Crop it to the DEM region first.",
    );
  const { fromArrayBuffer } = await import("geotiff");
  const tiff = await fromArrayBuffer(buffer);
  const image = await tiff.getImage();
  const keys = image.getGeoKeys() ?? {};
  if (
    keys.GeographicTypeGeoKey !== 4326 ||
    (keys.ProjectedCSTypeGeoKey && keys.ProjectedCSTypeGeoKey !== 0)
  )
    throw new Error("WorldCover raster must be EPSG:4326.");
  const [dx, dy] = image.getResolution();
  const directory = image.getFileDirectory() as unknown as Record<
    string,
    unknown
  >;
  if (!(dx > 0 && dy < 0) || directory.ModelTransformation)
    throw new Error("WorldCover raster must be north-up and unrotated.");
  const width = image.getWidth(),
    height = image.getHeight();
  if (width * height > 4_000_000)
    throw new Error(
      "Crop WorldCover to at most 4 million pixels before import.",
    );
  const [minLon, minLat, maxLon, maxLat] = image.getBoundingBox();
  const b = dem.bounds;
  if (
    b.minLon < minLon ||
    b.maxLon > maxLon ||
    b.minLat < minLat ||
    b.maxLat > maxLat
  )
    throw new Error("WorldCover raster must cover the entire active DEM grid.");
  const raster = await image.readRasters({ samples: [0], interleave: true });
  const nodata = image.getGDALNoData();
  return mergeWorldCoverClasses(dem, existing, (latitude, longitude) => {
    const col = Math.floor((longitude - minLon) / dx);
    const row = Math.floor((maxLat - latitude) / -dy);
    if (row < 0 || col < 0 || row >= height || col >= width) return null;
    const value = Number(raster[row * width + col]);
    return value === nodata || !Number.isFinite(value) ? null : value;
  });
}
