import { DEMDatasetHeader } from "../../types/dem";
import { LatLngPoint } from "../../types/trail";

const PUBLIC_ENDPOINT =
  process.env.EXPO_PUBLIC_ELEVATION_API_URL ||
  "https://api.opentopodata.org/v1";
const MAX_ROUTE_DISTANCE_METERS = 50_000;
const MAX_GRID_SIDE = 25;
const BATCH_SIZE = 100;

const distanceMeters = (a: LatLngPoint, b: LatLngPoint) => {
  const r = 6371000,
    dLat = ((b.latitude - a.latitude) * Math.PI) / 180,
    dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) *
      Math.cos((b.latitude * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface OpenTopoResponse {
  status?: string;
  error?: string;
  results?: { elevation: number | null }[];
}

/**
 * Builds a bounded DEM cost surface around two arbitrary WGS84 points.
 * The public default is deliberately replaceable with a self-hosted OpenTopoData
 * endpoint for production/offline region preparation.
 */
export async function fetchRemoteDemCorridor(
  source: LatLngPoint,
  destination: LatLngPoint,
): Promise<DEMDatasetHeader> {
  const routeDistance = distanceMeters(source, destination);
  if (!Number.isFinite(routeDistance) || routeDistance < 20)
    throw new Error("Choose endpoints at least 20 metres apart.");
  if (routeDistance > MAX_ROUTE_DISTANCE_METERS)
    throw new Error(
      "Automatic terrain download supports routes up to 50 km. Import a regional DEM for longer expeditions.",
    );
  const midLat = (source.latitude + destination.latitude) / 2;
  if (Math.abs(midLat) > 85)
    throw new Error(
      "Automatic terrain download is unavailable above 85° latitude. Import a polar DEM.",
    );
  const margin = Math.max(240, Math.min(3000, routeDistance * 0.45));
  const latMeters = 111320,
    lonMeters = Math.max(1000, 111320 * Math.cos((midLat * Math.PI) / 180));
  const minLat =
    Math.min(source.latitude, destination.latitude) - margin / latMeters;
  const maxLat =
    Math.max(source.latitude, destination.latitude) + margin / latMeters;
  const minLon =
    Math.min(source.longitude, destination.longitude) - margin / lonMeters;
  const maxLon =
    Math.max(source.longitude, destination.longitude) + margin / lonMeters;
  if (minLon < -180 || maxLon > 180)
    throw new Error(
      "Automatic terrain grids cannot cross the antimeridian. Import a prepared regional DEM.",
    );
  const height = (maxLat - minLat) * latMeters,
    width = (maxLon - minLon) * lonMeters;
  const spacing = Math.max(
    30,
    height / (MAX_GRID_SIDE - 1),
    width / (MAX_GRID_SIDE - 1),
  );
  const rows = Math.max(3, Math.ceil(height / spacing) + 1),
    cols = Math.max(3, Math.ceil(width / spacing) + 1);
  const points: LatLngPoint[] = [];
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++)
      points.push({
        latitude: maxLat - (row / (rows - 1)) * (maxLat - minLat),
        longitude: minLon + (col / (cols - 1)) * (maxLon - minLon),
      });
  const dataset = Math.abs(midLat) <= 60 ? "srtm30m" : "mapzen";
  const elevations: number[] = [];
  for (let offset = 0; offset < points.length; offset += BATCH_SIZE) {
    const chunk = points.slice(offset, offset + BATCH_SIZE);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    let response: Response;
    try {
      response = await fetch(`${PUBLIC_ENDPOINT}/${dataset}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locations: chunk
            .map((p) => `${p.latitude.toFixed(7)},${p.longitude.toFixed(7)}`)
            .join("|"),
          interpolation: "bilinear",
          nodata_value: -9999,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      throw new Error(
        `Terrain elevation download failed: ${error instanceof Error ? error.message : "network unavailable"}`,
      );
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok)
      throw new Error(
        `Terrain elevation service returned HTTP ${response.status}.`,
      );
    const payload = (await response.json()) as OpenTopoResponse;
    if (
      payload.status !== "OK" ||
      !Array.isArray(payload.results) ||
      payload.results.length !== chunk.length
    )
      throw new Error(
        payload.error || "Terrain elevation response was incomplete.",
      );
    for (const result of payload.results)
      elevations.push(
        typeof result.elevation === "number" &&
          Number.isFinite(result.elevation)
          ? result.elevation
          : -9999,
      );
    if (
      offset + BATCH_SIZE < points.length &&
      PUBLIC_ENDPOINT.includes("api.opentopodata.org")
    )
      await pause(1050);
  }
  if (elevations.every((value) => value === -9999))
    throw new Error("The elevation provider has no coverage for this region.");
  return {
    dataset: `${dataset.toUpperCase()} remote terrain grid`,
    source: `OpenTopoData ${dataset}; generated ${new Date().toISOString()}`,
    crs: "EPSG:4326",
    bounds: { minLat, maxLat, minLon, maxLon },
    dimensions: { rows, cols },
    resolutionMeters: spacing,
    verticalAccuracyMeters: dataset === "srtm30m" ? 16 : 20,
    nodataValue: -9999,
    elevations: Array.from({ length: rows }, (_, row) =>
      elevations.slice(row * cols, (row + 1) * cols),
    ),
  };
}
