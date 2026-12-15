import { LatLngPoint } from "../../types/trail";
import { haversineDistanceMeters } from "./haversine";
export const polylineDistanceMeters = (coordinates: [number, number][]) =>
  coordinates
    .slice(1)
    .reduce(
      (sum, p, i) => sum + haversineDistanceMeters(...coordinates[i], ...p),
      0,
    );

interface ProjectedPoint {
  point: LatLngPoint;
  distanceMeters: number;
  distanceAlongMeters: number;
}

/**
 * Finds the closest point on a polyline using a local equirectangular projection.
 * The projection is stable for the short trail segments used by the app, while
 * final distances are still measured with Haversine.
 */
export function closestPointOnPolyline(
  point: LatLngPoint,
  coordinates: [number, number][],
): ProjectedPoint {
  if (coordinates.length === 0) {
    throw new Error("Cannot snap to an empty trail geometry.");
  }

  const originLatRadians = (point.latitude * Math.PI) / 180;
  const metersPerLatDegree = 111_320;
  const metersPerLngDegree = Math.cos(originLatRadians) * 111_320;
  const toXY = ([lat, lng]: [number, number]) => ({
    x: (lng - point.longitude) * metersPerLngDegree,
    y: (lat - point.latitude) * metersPerLatDegree,
  });

  let bestPoint = { latitude: coordinates[0][0], longitude: coordinates[0][1] };
  let bestDistance = haversineDistanceMeters(
    point.latitude,
    point.longitude,
    bestPoint.latitude,
    bestPoint.longitude,
  );
  let bestDistanceAlong = 0;
  let traversedMeters = 0;

  for (let index = 0; index < coordinates.length - 1; index++) {
    const start = coordinates[index];
    const end = coordinates[index + 1];
    const a = toXY(start);
    const b = toXY(end);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const denominator = dx * dx + dy * dy;
    const fraction =
      denominator === 0
        ? 0
        : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / denominator));
    const candidate: LatLngPoint = {
      latitude: start[0] + (end[0] - start[0]) * fraction,
      longitude: start[1] + (end[1] - start[1]) * fraction,
    };
    const candidateDistance = haversineDistanceMeters(
      point.latitude,
      point.longitude,
      candidate.latitude,
      candidate.longitude,
    );
    const segmentMeters = haversineDistanceMeters(
      start[0],
      start[1],
      end[0],
      end[1],
    );

    if (candidateDistance < bestDistance) {
      bestDistance = candidateDistance;
      bestPoint = candidate;
      bestDistanceAlong = traversedMeters + segmentMeters * fraction;
    }
    traversedMeters += segmentMeters;
  }

  return {
    point: bestPoint,
    distanceMeters: bestDistance,
    distanceAlongMeters: bestDistanceAlong,
  };
}

export function slicePolylineBetween(
  coordinates: [number, number][],
  fromMeters: number,
  toMeters: number,
): [number, number][] {
  const total = polylineDistanceMeters(coordinates);
  const clampedFrom = Math.max(0, Math.min(total, fromMeters));
  const clampedTo = Math.max(0, Math.min(total, toMeters));
  const forward = clampedFrom <= clampedTo;
  const low = Math.min(clampedFrom, clampedTo);
  const high = Math.max(clampedFrom, clampedTo);
  const result: [number, number][] = [];
  let traversed = 0;

  const interpolate = (
    a: [number, number],
    b: [number, number],
    fraction: number,
  ): [number, number] => [
    a[0] + (b[0] - a[0]) * fraction,
    a[1] + (b[1] - a[1]) * fraction,
  ];

  for (let index = 0; index < coordinates.length - 1; index++) {
    const start = coordinates[index];
    const end = coordinates[index + 1];
    const edgeLength = haversineDistanceMeters(
      start[0],
      start[1],
      end[0],
      end[1],
    );
    const edgeStart = traversed;
    const edgeEnd = traversed + edgeLength;
    if (edgeEnd >= low && edgeStart <= high && edgeLength > 0) {
      const startFraction = Math.max(0, (low - edgeStart) / edgeLength);
      const endFraction = Math.min(1, (high - edgeStart) / edgeLength);
      const first = interpolate(start, end, startFraction);
      const last = interpolate(start, end, endFraction);
      if (result.length === 0) result.push(first);
      if (endFraction > startFraction) result.push(last);
    }
    traversed = edgeEnd;
  }

  if (result.length === 1) result.push(result[0]);
  return forward ? result : result.reverse();
}
