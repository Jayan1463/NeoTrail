import { distanceMeters, type TrackPoint } from "../../model/hike";

export const categories = ["Places", "Help", "Water", "Rest"] as const;
export type Category = (typeof categories)[number];
type Row = [number, number, string, string];
type Match = TrackPoint & { name: string; kind: string; km?: number };

export function findIndiaPlaces(
  category: Category,
  query: string,
  origin?: TrackPoint,
  kinds?: readonly string[],
): Match[] {
  const term = query.trim().toLowerCase();
  const nearby = category !== "Places";
  if (nearby ? !origin : term.length < 2) return [];
  // Load only on demand. The country index is sorted by latitude.
  const index: Record<Category, Row[]> = require("../../data/indiaPlaces.json");
  const extra: Partial<
    Record<Category, Row[]>
  > = require("../../data/indiaSupplement.json");
  const matches: Match[] = [];
  // Scan the small supplement separately to preserve the sorted index cutoff.
  for (const rows of [extra[category] ?? [], index[category]]) {
    for (const [latitude, longitude, type, label] of rows) {
      if (kinds && !kinds.includes(type)) continue;
      if (nearby && origin) {
        if (latitude < origin.latitude - 0.46) continue;
        if (latitude > origin.latitude + 0.46) break;
        if (Math.abs(longitude - origin.longitude) > 0.6) continue;
      } else if (!label.toLowerCase().includes(term)) continue;
      const km = origin
        ? distanceMeters(origin, { latitude, longitude }) / 1000
        : undefined;
      if (nearby && km !== undefined && km > 50) continue;
      const kind = type.replace(/_/g, " ");
      matches.push({
        latitude,
        longitude,
        km,
        kind,
        name: label || kind[0].toUpperCase() + kind.slice(1),
      });
    }
  }
  const rank = (m: Match) =>
    nearby
      ? 0
      : m.name
            .toLowerCase()
            .split(/[(),] */)
            .includes(term)
        ? 0
        : m.name.toLowerCase().startsWith(term)
          ? 1
          : 2;
  return matches
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.km ?? 0) - (b.km ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 6);
}
