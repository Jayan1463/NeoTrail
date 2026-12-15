import type { DEMBounds, DEMDatasetHeader } from "../../types/dem";
import type { LatLngPoint } from "../../types/trail";
export interface RegionalMetadata {
  dataset: string;
  source: string;
  rows: number;
  cols: number;
  bounds: DEMBounds;
  resolutionMeters: number;
  elevationScale: number;
  nodataEncoded: number;
  landCover: { dataset: string; year: number; attribution: string };
}
export function regionalWindow(
  meta: RegionalMetadata,
  source: LatLngPoint,
  destination: LatLngPoint,
  maxSide = 700,
) {
  const b = meta.bounds;
  if (
    ![source, destination].every(
      (p) =>
        Number.isFinite(p.latitude) &&
        Number.isFinite(p.longitude) &&
        p.latitude >= b.minLat &&
        p.latitude <= b.maxLat &&
        p.longitude >= b.minLon &&
        p.longitude <= b.maxLon,
    )
  )
    return null;
  const dy = (b.maxLat - b.minLat) / (meta.rows - 1),
    dx = (b.maxLon - b.minLon) / (meta.cols - 1);
  const latMargin = 0.009,
    lonMargin =
      0.009 / Math.max(0.1, Math.cos((source.latitude * Math.PI) / 180));
  const row0 = Math.max(
    0,
    Math.floor(
      (b.maxLat - Math.max(source.latitude, destination.latitude) - latMargin) /
        dy,
    ),
  );
  const row1 = Math.min(
    meta.rows - 1,
    Math.ceil(
      (b.maxLat - Math.min(source.latitude, destination.latitude) + latMargin) /
        dy,
    ),
  );
  const col0 = Math.max(
    0,
    Math.floor(
      (Math.min(source.longitude, destination.longitude) -
        b.minLon -
        lonMargin) /
        dx,
    ),
  );
  const col1 = Math.min(
    meta.cols - 1,
    Math.ceil(
      (Math.max(source.longitude, destination.longitude) -
        b.minLon +
        lonMargin) /
        dx,
    ),
  );
  const rowCount = Math.min(maxSide, row1 - row0 + 1),
    colCount = Math.min(maxSide, col1 - col0 + 1);
  const rowStep = (row1 - row0) / Math.max(1, rowCount - 1),
    colStep = (col1 - col0) / Math.max(1, colCount - 1);
  const stride = Math.max(1, rowStep, colStep);
  // Preserve the complete endpoint extent, including tile edges. Coarser grids
  // sample the nearest original cell at each evenly spaced target position.
  const rowIndexes = Array.from({ length: rowCount }, (_, i) =>
    Math.round(row0 + i * rowStep),
  );
  const colIndexes = Array.from({ length: colCount }, (_, i) =>
    Math.round(col0 + i * colStep),
  );
  return {
    rowIndexes,
    colIndexes,
    stride,
    bounds: {
      maxLat: b.maxLat - rowIndexes[0] * dy,
      minLat: b.maxLat - rowIndexes.at(-1)! * dy,
      minLon: b.minLon + colIndexes[0] * dx,
      maxLon: b.minLon + colIndexes.at(-1)! * dx,
    },
  };
}
export function regionalHeader(
  meta: RegionalMetadata,
  window: NonNullable<ReturnType<typeof regionalWindow>>,
  elevations: number[][],
): DEMDatasetHeader {
  return {
    dataset: meta.dataset,
    source: `${meta.source}; regional crop; 0.5 m elevation quantization`,
    crs: "EPSG:4326",
    bounds: window.bounds,
    dimensions: {
      rows: window.rowIndexes.length,
      cols: window.colIndexes.length,
    },
    resolutionMeters: meta.resolutionMeters * window.stride,
    verticalAccuracyMeters: 4,
    nodataValue: -9999,
    elevations,
  };
}
