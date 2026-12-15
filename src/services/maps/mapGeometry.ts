import type { TrackPoint } from "../../model/hike";
import { routeCurve } from "../../components/routeCurve";

export function validMapPoint(p: TrackPoint): boolean {
  return (
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  );
}

/** Fit the shortest longitude span, including tracks crossing the date line. */
export function mapBounds(
  points: TrackPoint[],
): [number, number, number, number] | null {
  const valid = points.filter(validMapPoint);
  if (!valid.length) return null;
  const longitudes = valid
    .map((p) => (p.longitude + 360) % 360)
    .sort((a, b) => a - b);
  let gap = -1,
    start = 0;
  for (let i = 0; i < longitudes.length; i++) {
    const next = (i + 1) % longitudes.length;
    const distance = longitudes[next] + (next === 0 ? 360 : 0) - longitudes[i];
    if (distance > gap) {
      gap = distance;
      start = next;
    }
  }
  let west = longitudes[start];
  if (west > 180) west -= 360;
  const east = west + Math.max(360 - gap, 0.0002);
  let minLatitude = 85.0511,
    maxLatitude = -85.0511;
  for (const point of valid) {
    const latitude = Math.max(-85.0511, Math.min(85.0511, point.latitude));
    minLatitude = Math.min(minLatitude, latitude);
    maxLatitude = Math.max(maxLatitude, latitude);
  }
  const south = Math.max(-85.0511, minLatitude - 0.0001);
  const north = Math.min(85.0511, maxLatitude + 0.0001);
  return [west, south, east, north];
}

/** Segment gaps and invalid fixes must never become invented connecting legs. */
export function mapLineData(
  points: TrackPoint[],
  starts: number[],
  curved: boolean,
): GeoJSON.Feature<GeoJSON.MultiLineString> {
  const boundaries = [
    ...new Set([
      0,
      ...starts.filter(
        (n) => Number.isInteger(n) && n >= 0 && n < points.length,
      ),
    ]),
  ].sort((a, b) => a - b);
  const coordinates: number[][][] = [];
  for (let i = 0; i < boundaries.length; i++) {
    let segment: TrackPoint[] = [];
    const finish = () => {
      if (segment.length > 1)
        coordinates.push(
          (curved ? routeCurve(segment) : segment).map((p) => [
            p.longitude,
            p.latitude,
          ]),
        );
      segment = [];
    };
    for (const p of points.slice(boundaries[i], boundaries[i + 1])) {
      if (validMapPoint(p)) segment.push(p);
      else finish();
    }
    finish();
  }
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "MultiLineString", coordinates },
  };
}
