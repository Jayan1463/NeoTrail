import rawNetwork from "../../data/trails/alpineTrailNetwork.json";
import type {
  LatLngPoint,
  TrailNetworkDataset,
  TrailSegment,
} from "../../types/trail";
import { fetchOverpassTrails } from "../import/overpassTrails";

export interface DiscoveredTrail {
  id: string;
  segment: TrailSegment;
  source: "nearby" | "alpine";
  category: "Paths" | "Tracks";
  distanceFromCenterMeters?: number;
}

const alpineNetwork = rawNetwork as unknown as TrailNetworkDataset;
const genericNames = new Set([
  "alpine trail",
  "forest track",
  "path",
  "footway",
  "track",
  "trail",
]);

export function distanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const radians = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * radians;
  const dLon = (b.longitude - a.longitude) * radians;
  const latA = a.latitude * radians;
  const latB = b.latitude * radians;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function geometryLength(coordinates: [number, number][]): number {
  let total = 0;
  for (let index = 1; index < coordinates.length; index++) {
    total += distanceMeters(
      {
        latitude: coordinates[index - 1][0],
        longitude: coordinates[index - 1][1],
      },
      { latitude: coordinates[index][0], longitude: coordinates[index][1] },
    );
  }
  return Math.round(total);
}

function isUsableName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.trim().length > 2 &&
    !genericNames.has(name.trim().toLowerCase())
  );
}

export function bundledAlpineTrails(): DiscoveredTrail[] {
  const longestByName = new Map<string, TrailSegment>();
  for (const segment of alpineNetwork.segments) {
    if (
      !isUsableName(segment.name) ||
      segment.distanceMeters < 120 ||
      segment.coordinates.length < 2 ||
      segment.status === "closed" ||
      segment.status === "restricted"
    )
      continue;
    const existing = longestByName.get(segment.name);
    if (!existing || segment.distanceMeters > existing.distanceMeters)
      longestByName.set(segment.name, segment);
  }
  return [...longestByName.values()]
    .sort((a, b) => b.distanceMeters - a.distanceMeters)
    .map((segment) => ({
      id: `alpine-${segment.id}`,
      segment,
      source: "alpine" as const,
      category:
        segment.highway === "track" ? ("Tracks" as const) : ("Paths" as const),
    }));
}

interface TrailFeature {
  type?: string;
  properties?: Record<string, unknown>;
  geometry?: { type?: string; coordinates?: unknown };
}

export function nearbyTrailsFromGeoJson(
  text: string,
  center: LatLngPoint,
): DiscoveredTrail[] {
  const document = JSON.parse(text) as { features?: TrailFeature[] };
  if (!Array.isArray(document.features))
    throw new Error("Nearby trail response is invalid.");
  const results: DiscoveredTrail[] = [];
  const seen = new Set<string>();
  for (const feature of document.features) {
    const properties = feature.properties ?? {};
    if (
      feature.geometry?.type !== "LineString" ||
      !Array.isArray(feature.geometry.coordinates)
    )
      continue;
    if (
      properties.access === "private" ||
      properties.access === "no" ||
      properties.foot === "no"
    )
      continue;
    const coordinates: [number, number][] = [];
    for (const coordinate of feature.geometry.coordinates) {
      if (!Array.isArray(coordinate) || coordinate.length < 2) continue;
      const [longitude, latitude] = coordinate;
      if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 85 ||
        Math.abs(longitude) > 180
      )
        continue;
      coordinates.push([latitude, longitude]);
    }
    if (coordinates.length < 2) continue;
    const length = geometryLength(coordinates);
    if (length < 120) continue;
    const id =
      typeof properties.osm_id === "number" ||
      typeof properties.osm_id === "string"
        ? `osm-${properties.osm_id}`
        : `osm-${coordinates[0].join("-")}-${coordinates[coordinates.length - 1].join("-")}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const midpoint = coordinates[Math.floor(coordinates.length / 2)];
    const sacScale =
      typeof properties.sac_scale === "string"
        ? properties.sac_scale
        : undefined;
    const highway =
      typeof properties.highway === "string" ? properties.highway : "path";
    const segment: TrailSegment = {
      id,
      name: isUsableName(properties.name)
        ? properties.name.trim()
        : highway === "track"
          ? "Unnamed mapped track"
          : "Unnamed mapped path",
      startNodeId: `${id}-start`,
      endNodeId: `${id}-end`,
      distanceMeters: length,
      status: "open",
      difficulty: sacScale?.includes("alpine")
        ? "strenuous"
        : sacScale?.includes("mountain")
          ? "moderate"
          : "easy",
      bidirectional: properties.oneway !== "yes",
      coordinates,
      highway,
      sacScale,
      surface:
        typeof properties.surface === "string" ? properties.surface : undefined,
    };
    results.push({
      id,
      segment,
      source: "nearby",
      category: highway === "track" ? "Tracks" : "Paths",
      distanceFromCenterMeters: Math.round(
        distanceMeters(center, {
          latitude: midpoint[0],
          longitude: midpoint[1],
        }),
      ),
    });
  }
  return results.sort(
    (a, b) =>
      (a.distanceFromCenterMeters ?? 0) - (b.distanceFromCenterMeters ?? 0),
  );
}

export async function fetchNearbyDiscoveredTrails(
  center: LatLngPoint,
): Promise<DiscoveredTrail[]> {
  const geoJson = await fetchOverpassTrails(center, 3500);
  return nearbyTrailsFromGeoJson(geoJson, center);
}
