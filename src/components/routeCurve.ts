import { distanceMeters, type TrackPoint } from "../model/hike";

// Display-only corner rounding. Navigation and terrain validation use the
// original route. Each curve stays within six metres of its original vertex.
export function routeCurve(points: TrackPoint[]): TrackPoint[] {
  if (points.length < 3) return points;
  const result = [points[0]];
  const mix = (a: TrackPoint, b: TrackPoint, t: number): TrackPoint => ({
    latitude: a.latitude + (b.latitude - a.latitude) * t,
    longitude: a.longitude + (b.longitude - a.longitude) * t,
  });
  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1],
      corner = points[i],
      after = points[i + 1];
    const incoming = distanceMeters(before, corner),
      outgoing = distanceMeters(corner, after);
    if (
      incoming < 0.1 ||
      outgoing < 0.1 ||
      Math.abs(after.longitude - before.longitude) > 180
    ) {
      result.push(corner);
      continue;
    }
    const trim = Math.min(6, incoming * 0.2, outgoing * 0.2);
    const entry = mix(corner, before, trim / incoming);
    const exit = mix(corner, after, trim / outgoing);
    result.push(entry);
    for (let step = 1; step <= 6; step++) {
      const t = step / 6;
      result.push(mix(mix(entry, corner, t), mix(corner, exit, t), t));
    }
  }
  result.push(points[points.length - 1]);
  return result;
}
