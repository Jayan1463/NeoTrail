import type { LatLngPoint } from "../../types/trail";

const COLLECTION = "cop-dem-glo-30-dged-cog";
const BASE = `https://stac.dataspace.copernicus.eu/v1/collections/${COLLECTION}/items`;

export interface DemStacItem {
  id: string;
  assetHref: string;
}

export function demStacSearchUrl(point: LatLngPoint, radiusKm = 2): string {
  const { latitude, longitude } = point;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 85 ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(radiusKm) ||
    radiusKm <= 0 ||
    radiusKm > 10
  )
    throw new Error("Invalid DEM search area.");
  const latDelta = radiusKm / 111;
  const lonDelta = radiusKm / (111 * Math.cos((latitude * Math.PI) / 180));
  const bbox = [
    longitude - lonDelta,
    latitude - latDelta,
    longitude + lonDelta,
    latitude + latDelta,
  ];
  if (bbox[0] < -180 || bbox[2] > 180)
    throw new Error("Search across the antimeridian is unsupported.");
  return `${BASE}?bbox=${bbox.join(",")}&limit=10`;
}

export function parseDemStacItems(value: unknown): DemStacItem[] {
  const collection = value as {
    features?: { id?: unknown; assets?: { data?: { href?: unknown } } }[];
  };
  if (!collection || !Array.isArray(collection.features))
    throw new Error("Invalid Copernicus STAC response.");
  return collection.features.flatMap((item) =>
    typeof item.id === "string" && typeof item.assets?.data?.href === "string"
      ? [{ id: item.id, assetHref: item.assets.data.href }]
      : [],
  );
}

export async function findCopernicusDemItems(
  point: LatLngPoint,
): Promise<DemStacItem[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(demStacSearchUrl(point), {
      signal: controller.signal,
    });
    if (!response.ok)
      throw new Error(
        `Copernicus STAC is unavailable (HTTP ${response.status}).`,
      );
    return parseDemStacItems(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
