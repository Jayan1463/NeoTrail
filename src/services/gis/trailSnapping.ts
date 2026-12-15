/**
 * TRAILGUARD Android: Proximity Trail Snapping & Boundary Safety
 *
 * Evaluates arbitrary map coordinates against known trail network access nodes.
 * Enforces a documented safety threshold of 1000m (1.0 km).
 */

import { TrailNode, LatLngPoint, SnapResult } from "../../types/trail";
import { haversineDistanceMeters } from "./haversine";

export const DEFAULT_MAX_SNAP_METERS = 1000; // 1.0 km safety threshold

export function snapPointToTrailNetwork(
  point: LatLngPoint,
  nodes: TrailNode[],
  maxSnapDistanceMeters: number = DEFAULT_MAX_SNAP_METERS,
): SnapResult {
  if (nodes.length === 0) {
    throw new Error("Trail network has no valid nodes to snap to.");
  }

  let closestNode: TrailNode = nodes[0];
  let minDistance = haversineDistanceMeters(
    point.latitude,
    point.longitude,
    closestNode.lat,
    closestNode.lng,
  );

  for (let i = 1; i < nodes.length; i++) {
    const node = nodes[i];
    const dist = haversineDistanceMeters(
      point.latitude,
      point.longitude,
      node.lat,
      node.lng,
    );
    if (dist < minDistance) {
      minDistance = dist;
      closestNode = node;
    }
  }

  const isWithin = minDistance <= maxSnapDistanceMeters;

  let message = "";
  if (minDistance === 0) {
    message = `Exact node match: ${closestNode.name}`;
  } else if (isWithin) {
    message = `Snapped to nearest trail access point "${closestNode.name}" (${minDistance}m away).`;
  } else {
    message = `Selected coordinate is outside the Silverpine Alpine Reserve trail network (${(minDistance / 1000).toFixed(1)} km away). Nearest trailhead is "${closestNode.name}".`;
  }

  return {
    originalPoint: point,
    snappedNode: closestNode,
    distanceMeters: minDistance,
    isWithinThreshold: isWithin,
    thresholdMeters: maxSnapDistanceMeters,
    message,
  };
}

export function snapPointToNearestTrailNode(
  point: LatLngPoint,
  nodesOrDataset: TrailNode[] | { nodes: TrailNode[] },
  maxSnapDistanceMeters: number = DEFAULT_MAX_SNAP_METERS,
): SnapResult {
  const nodes = Array.isArray(nodesOrDataset)
    ? nodesOrDataset
    : nodesOrDataset.nodes;
  return snapPointToTrailNetwork(point, nodes, maxSnapDistanceMeters);
}
