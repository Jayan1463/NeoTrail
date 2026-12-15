import type { LatLngPoint } from "../../types/trail";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const MAX_WAYS = 5000;

interface OverpassWay {
  type: string;
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

export function overpassTrailQuery(
  point: LatLngPoint,
  radiusMeters = 2000,
): string {
  if (
    !Number.isFinite(point.latitude) ||
    !Number.isFinite(point.longitude) ||
    Math.abs(point.latitude) > 85 ||
    Math.abs(point.longitude) > 180 ||
    !Number.isInteger(radiusMeters) ||
    radiusMeters < 100 ||
    radiusMeters > 5000
  ) {
    throw new Error(
      "Choose a valid point and a 100–5000 m trail search radius.",
    );
  }
  const { latitude, longitude } = point;
  return `[out:json][timeout:25];way(around:${radiusMeters},${latitude},${longitude})[highway~"^(path|footway|track|steps|bridleway|pedestrian)$"];out tags geom;`;
}

export function overpassWaysToGeoJson(value: unknown): string {
  const doc = value as { elements?: OverpassWay[] };
  if (!doc || !Array.isArray(doc.elements))
    throw new Error("Overpass returned an invalid response.");
  if (doc.elements.length > MAX_WAYS)
    throw new Error("Too many trail ways. Choose a smaller area.");
  const features = doc.elements.flatMap((way) => {
    if (
      way.type !== "way" ||
      !Array.isArray(way.geometry) ||
      way.geometry.length < 2
    )
      return [];
    const coordinates = way.geometry.map((p) => [p.lon, p.lat]);
    if (
      coordinates.some(
        ([lon, lat]) =>
          !Number.isFinite(lon) ||
          !Number.isFinite(lat) ||
          Math.abs(lon) > 180 ||
          Math.abs(lat) > 85,
      )
    )
      return [];
    return [
      {
        type: "Feature",
        properties: { ...way.tags, osm_id: way.id },
        geometry: { type: "LineString", coordinates },
      },
    ];
  });
  if (!features.length)
    throw new Error("No mapped trail ways were found nearby.");
  return JSON.stringify({ type: "FeatureCollection", features });
}

export async function fetchOverpassTrails(
  point: LatLngPoint,
  radiusMeters = 2000,
): Promise<string> {
  const query = overpassTrailQuery(point, radiusMeters);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!response.ok)
      throw new Error(
        `Overpass is unavailable (HTTP ${response.status}). Try again later.`,
      );
    return overpassWaysToGeoJson(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
