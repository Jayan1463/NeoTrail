/**
 * TRAILGUARD Android: Real-Time Navigation Engine
 *
 * Tracks user progress along a calculated route, advances turn-by-turn
 * steps when waypoints are reached, computes live ETA and remaining distance,
 * and detects off-route deviations for automatic recalculation.
 */

import { closestPointOnPolyline } from "../gis/polyline";
import { SpatialIndex } from "../gis/SpatialIndex";
import {
  LatLngPoint,
  RealRouteResult,
  NavigationSessionState,
} from "../../types/trail";

export interface NavigationPolicy {
  stepCompletionMeters: number;
  offRouteMeters: number;
  requiredConsecutiveOffRouteSamples: number;
  accuracyMultiplier: number;
}

export const DEFAULT_NAVIGATION_POLICY: NavigationPolicy = {
  stepCompletionMeters: 30,
  offRouteMeters: 65,
  requiredConsecutiveOffRouteSamples: 2,
  accuracyMultiplier: 1.5,
};

/**
 * Calculates geodesic distance between two points in meters using Haversine formula.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculates shortest distance from a point to a line segment in meters.
 */
function distanceToSegmentMeters(
  p: LatLngPoint,
  a: LatLngPoint,
  b: LatLngPoint,
): number {
  const dAB = calculateDistanceMeters(
    a.latitude,
    a.longitude,
    b.latitude,
    b.longitude,
  );
  if (dAB === 0) {
    return calculateDistanceMeters(
      p.latitude,
      p.longitude,
      a.latitude,
      a.longitude,
    );
  }

  // Projection factor t
  const dAP = calculateDistanceMeters(
    a.latitude,
    a.longitude,
    p.latitude,
    p.longitude,
  );
  const dBP = calculateDistanceMeters(
    b.latitude,
    b.longitude,
    p.latitude,
    p.longitude,
  );

  // If closest to an endpoint
  if (dAP * dAP > dAB * dAB + dBP * dBP) return dBP;
  if (dBP * dBP > dAB * dAB + dAP * dAP) return dAP;

  // Approximate perpendicular distance via triangle area (Heron's formula)
  const s = (dAB + dAP + dBP) / 2;
  const area = Math.sqrt(Math.max(0, s * (s - dAB) * (s - dAP) * (s - dBP)));
  return (2 * area) / dAB;
}

/**
 * Finds minimum distance between user GPS position and the entire route polyline.
 */
export function getMinimumDistanceToRoute(
  userPos: LatLngPoint,
  routeCoordinates: [number, number][],
): number {
  if (routeCoordinates.length < 2) return Infinity;

  let minDistance = Infinity;
  for (let i = 0; i < routeCoordinates.length - 1; i++) {
    const a: LatLngPoint = {
      latitude: routeCoordinates[i][0],
      longitude: routeCoordinates[i][1],
    };
    const b: LatLngPoint = {
      latitude: routeCoordinates[i + 1][0],
      longitude: routeCoordinates[i + 1][1],
    };

    const dist = distanceToSegmentMeters(userPos, a, b);
    if (dist < minDistance) {
      minDistance = dist;
    }
  }

  return minDistance;
}

/**
 * Formats a Date object into a clean local ETA string like "5:42 PM".
 */
export function formatETA(targetTime: Date): string {
  let hours = targetTime.getHours();
  const minutes = targetTime.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12; // '0' should be '12'
  const minutesStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
  return `${hours}:${minutesStr} ${ampm}`;
}

/**
 * Initializes a new navigation session from a calculated route.
 */
export function initializeNavigationSession(
  route: RealRouteResult,
  userLocation?: LatLngPoint | null,
): NavigationSessionState {
  const now = new Date();
  const etaDate = new Date(
    now.getTime() + route.estimatedDurationMinutes * 60000,
  );

  let initialStepIndex = 0;
  let distanceToNext = 0;

  if (route.steps.length > 0) {
    const firstStep = route.steps[0];
    if (userLocation) {
      distanceToNext = calculateDistanceMeters(
        userLocation.latitude,
        userLocation.longitude,
        firstStep.location.latitude,
        firstStep.location.longitude,
      );
    } else {
      distanceToNext = firstStep.distanceMeters;
    }
  }

  return {
    isActive: true,
    currentStepIndex: initialStepIndex,
    remainingDistanceMeters: route.totalDistanceMeters,
    remainingDurationMinutes: route.estimatedDurationMinutes,
    estimatedArrivalTime: formatETA(etaDate),
    distanceToNextStepMeters: distanceToNext,
    isOffRoute: false,
    isRerouting: false,
    consecutiveOffRouteSamples: 0,
    distanceFromRouteMeters: userLocation
      ? getMinimumDistanceToRoute(userLocation, route.routeCoordinates)
      : undefined,
  };
}

/**
 * Updates navigation session on receiving a new GPS fix.
 */
export function processLocationUpdate(
  currentState: NavigationSessionState,
  userLocation: LatLngPoint,
  route: RealRouteResult,
  heading?: number,
  speedMs?: number,
  horizontalAccuracyMeters?: number,
  policy: NavigationPolicy = DEFAULT_NAVIGATION_POLICY,
): NavigationSessionState {
  if (!currentState.isActive || !route.success || route.steps.length === 0) {
    return currentState;
  }

  const geometry = getRouteGeometry(route.routeCoordinates);
  if (geometry.length === 0) return currentState;
  const accuracy = Number.isFinite(horizontalAccuracyMeters)
    ? Math.max(0, horizontalAccuracyMeters!)
    : 0;
  const threshold = Math.max(
    policy.offRouteMeters,
    accuracy * policy.accuracyMultiplier,
  );
  const nowMs = Date.now();
  const elapsed = currentState.lastFixTimeMs
    ? Math.max(0, (nowMs - currentState.lastFixTimeMs) / 1000)
    : 0;
  const observedTravel = currentState.lastFixLocation
    ? calculateDistanceMeters(
        userLocation.latitude,
        userLocation.longitude,
        currentState.lastFixLocation.latitude,
        currentState.lastFixLocation.longitude,
      )
    : 0;
  const expectedTravel = Math.max(
    observedTravel,
    Math.max(0, speedMs ?? 0) * elapsed,
  );
  const candidates = geometry.index.near(
    userLocation.latitude,
    userLocation.longitude,
    threshold,
  );
  let best:
    | {
        distance: number;
        progress: number;
        index: number;
        point: LatLngPoint;
        score: number;
      }
    | undefined;
  for (const i of candidates) {
    const edge = geometry.edges[i];
    const projected = closestPointOnPolyline(userLocation, [edge.a, edge.b]);
    const progress = edge.start + projected.distanceAlongMeters;
    const previous = currentState.progressMeters;
    if (
      previous !== undefined &&
      Math.abs(progress - previous) >
        Math.max(80, expectedTravel * 2 + accuracy * 2)
    )
      continue;
    const bearing =
      (Math.atan2(
        (edge.b[1] - edge.a[1]) * Math.cos((edge.a[0] * Math.PI) / 180),
        edge.b[0] - edge.a[0],
      ) *
        180) /
      Math.PI;
    const headingDifference =
      heading !== undefined && heading >= 0 && (speedMs ?? 0) > 0.8
        ? Math.abs(((bearing - heading + 540) % 360) - 180)
        : 0;
    const continuityPenalty =
      previous === undefined
        ? 0
        : Math.abs(progress - previous - expectedTravel) * 0.15;
    const score =
      projected.distanceMeters +
      continuityPenalty +
      (headingDifference / 180) * 30;
    if (!best || score < best.score)
      best = {
        distance: projected.distanceMeters,
        progress,
        index: i,
        point: projected.point,
        score,
      };
  }
  const distanceFromRouteMeters =
    best?.distance ??
    getMinimumDistanceToRoute(userLocation, route.routeCoordinates);
  const outside = !best || distanceFromRouteMeters > threshold;
  const consecutiveOffRouteSamples = outside
    ? (currentState.consecutiveOffRouteSamples ?? 0) + 1
    : 0;
  // Poor fixes can detect uncertainty but never advance the user to another branch.
  const accepted = !outside && accuracy <= 100;
  const progress = accepted
    ? best!.progress
    : (currentState.progressMeters ?? 0);
  const remainingFraction = Math.max(0, 1 - progress / geometry.length);
  const end = route.routeCoordinates[route.routeCoordinates.length - 1];
  const endpointDistance = calculateDistanceMeters(
    userLocation.latitude,
    userLocation.longitude,
    ...end,
  );
  const hasArrived =
    accepted &&
    accuracy <= 30 &&
    geometry.length - progress <= 15 &&
    endpointDistance <= 20;
  let currentStepIndex = currentState.currentStepIndex;
  if (accepted) {
    let previousAlong = 0;
    for (let i = 0; i < route.steps.length; i++) {
      const step = route.steps[i];
      let nearest = Infinity,
        along = previousAlong;
      for (const edge of geometry.edges) {
        const projection = closestPointOnPolyline(step.location, [
          edge.a,
          edge.b,
        ]);
        const candidate = edge.start + projection.distanceAlongMeters;
        if (candidate + 1 < previousAlong) continue;
        if (projection.distanceMeters < nearest) {
          nearest = projection.distanceMeters;
          along = candidate;
        }
      }
      previousAlong = along;
      if (progress + policy.stepCompletionMeters >= along)
        currentStepIndex = Math.min(i + 1, route.steps.length - 1);
    }
  }
  const next = route.steps[currentStepIndex];
  const nextProjection = closestPointOnPolyline(
    next.location,
    route.routeCoordinates,
  );
  const remainingDuration = hasArrived
    ? 0
    : Math.max(
        1,
        Math.round(route.estimatedDurationMinutes * remainingFraction),
      );
  return {
    ...currentState,
    currentStepIndex,
    progressMeters: accepted ? progress : currentState.progressMeters,
    matchedSegmentIndex: accepted
      ? best!.index
      : currentState.matchedSegmentIndex,
    projectedLocation: accepted ? best!.point : currentState.projectedLocation,
    remainingDistanceMeters: hasArrived
      ? 0
      : Math.round(route.totalDistanceMeters * remainingFraction),
    remainingDurationMinutes: remainingDuration,
    estimatedArrivalTime: formatETA(
      new Date(nowMs + remainingDuration * 60000),
    ),
    distanceToNextStepMeters: Math.max(
      0,
      Math.round(nextProjection.distanceAlongMeters - progress),
    ),
    isOffRoute:
      consecutiveOffRouteSamples >= policy.requiredConsecutiveOffRouteSamples,
    consecutiveOffRouteSamples,
    lastKnownHeading: heading,
    lastKnownSpeedMs: speedMs,
    lastFixTimeMs: nowMs,
    lastFixLocation: userLocation,
    hasArrived,
    isActive: !hasArrived,
    distanceFromRouteMeters,
  };
}

type RouteGeometry = {
  length: number;
  edges: { a: [number, number]; b: [number, number]; start: number }[];
  index: SpatialIndex<number>;
};
const routeGeometryCache = new WeakMap<[number, number][], RouteGeometry>();
function getRouteGeometry(coordinates: [number, number][]): RouteGeometry {
  const cached = routeGeometryCache.get(coordinates);
  if (cached) return cached;
  let length = 0;
  const edges: RouteGeometry["edges"] = [];
  for (let i = 1; i < coordinates.length; i++) {
    const a = coordinates[i - 1],
      b = coordinates[i];
    edges.push({ a, b, start: length });
    length += calculateDistanceMeters(...a, ...b);
  }
  const index = new SpatialIndex(
    edges.map((e, value) => ({
      value,
      minLat: Math.min(e.a[0], e.b[0]),
      maxLat: Math.max(e.a[0], e.b[0]),
      minLon: Math.min(e.a[1], e.b[1]),
      maxLon: Math.max(e.a[1], e.b[1]),
    })),
  );
  const result = { length, edges, index };
  routeGeometryCache.set(coordinates, result);
  return result;
}

export const navigationEngine = {
  calculateDistanceMeters,
  getMinimumDistanceToRoute,
  formatETA,
  initializeNavigationSession,
  processLocationUpdate,
};
