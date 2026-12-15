/**
 * TRAILGUARD Android: Unified Route Planning Service
 *
 * Coordinates graph pathfinding, arbitrary coordinate proximity snapping,
 * boundary validation, and algorithm selection.
 */

import { TrailGraph } from "../graph/TrailGraph";
import {
  RouteResult,
  RoutingAlgorithm,
  LatLngPoint,
  SnapResult,
  TrailNetworkDataset,
} from "../../types/trail";

import { findRouteAStar } from "./astar";
import { findRouteDijkstra } from "./dijkstra";
import {
  snapPointToTrailNetwork,
  DEFAULT_MAX_SNAP_METERS,
} from "../gis/trailSnapping";

export interface PlanRouteParams {
  startNodeId: string;
  destinationNodeId: string;
  algorithm: RoutingAlgorithm;
  graph: TrailGraph;
  walkingSpeedKmH?: number;
}

export function planShortestRoute(params: PlanRouteParams): RouteResult {
  const {
    startNodeId,
    destinationNodeId,
    algorithm,
    graph,
    walkingSpeedKmH = 4.0,
  } = params;

  if (algorithm === "A*") {
    return findRouteAStar(startNodeId, destinationNodeId, graph, {
      walkingSpeedKmH,
    });
  } else {
    return findRouteDijkstra(startNodeId, destinationNodeId, graph, {
      walkingSpeedKmH,
    });
  }
}

export interface PlanRouteFromCoordinatesParams {
  sourcePoint: LatLngPoint;
  destinationPoint: LatLngPoint;
  algorithm: RoutingAlgorithm;
  graph: TrailGraph;
  walkingSpeedKmH?: number;
  maxSnapDistanceMeters?: number;
}

export function planRouteFromCoordinates(
  params: PlanRouteFromCoordinatesParams,
): RouteResult {
  const {
    sourcePoint,
    destinationPoint,
    algorithm,
    graph,
    walkingSpeedKmH = 4.0,
    maxSnapDistanceMeters = DEFAULT_MAX_SNAP_METERS,
  } = params;

  const nodes = graph.getAllNodes();

  // 1. Proximity Snapping
  const sourceSnap: SnapResult = snapPointToTrailNetwork(
    sourcePoint,
    nodes,
    maxSnapDistanceMeters,
  );
  const destSnap: SnapResult = snapPointToTrailNetwork(
    destinationPoint,
    nodes,
    maxSnapDistanceMeters,
  );

  // 2. Boundary Verification: ensure points are within supported trail coverage
  if (!sourceSnap.isWithinThreshold) {
    return {
      success: false,
      status: "out_of_bounds",
      message: `Starting location is outside the Silverpine Alpine Reserve trail network (${(sourceSnap.distanceMeters / 1000).toFixed(1)} km away). Nearest supported trailhead is "${sourceSnap.snappedNode.name}".`,
      algorithm,
      pathNodeIds: [],
      pathNodes: [],
      pathSegments: [],
      steps: [],
      totalDistanceMeters: 0,
      totalDistanceKm: 0,
      estimatedDurationMinutes: 0,
      walkingSpeedKmH,
      routeCoordinates: [],
      statistics: { executionTimeMs: 0, nodesEvaluated: 0, queueOperations: 0 },
      sourceSnap,
      destinationSnap: destSnap,
    };
  }

  if (!destSnap.isWithinThreshold) {
    return {
      success: false,
      status: "out_of_bounds",
      message: `Destination location is outside the Silverpine Alpine Reserve trail network (${(destSnap.distanceMeters / 1000).toFixed(1)} km away). Nearest supported trailhead is "${destSnap.snappedNode.name}".`,
      algorithm,
      pathNodeIds: [],
      pathNodes: [],
      pathSegments: [],
      steps: [],
      totalDistanceMeters: 0,
      totalDistanceKm: 0,
      estimatedDurationMinutes: 0,
      walkingSpeedKmH,
      routeCoordinates: [],
      statistics: { executionTimeMs: 0, nodesEvaluated: 0, queueOperations: 0 },
      sourceSnap,
      destinationSnap: destSnap,
    };
  }

  // 3. Compute shortest path between snapped trail access nodes
  const routeResult = planShortestRoute({
    startNodeId: sourceSnap.snappedNode.id,
    destinationNodeId: destSnap.snappedNode.id,
    algorithm,
    graph,
    walkingSpeedKmH,
  });

  return {
    ...routeResult,
    sourceSnap,
    destinationSnap: destSnap,
  };
}

export function planRoute(
  sourcePoint: LatLngPoint,
  destinationPoint: LatLngPoint,
  dataset: TrailNetworkDataset,
  options?: {
    algorithm?: RoutingAlgorithm;
    walkingSpeedKmH?: number;
    maxSnapDistanceMeters?: number;
  },
): RouteResult {
  const graph = new TrailGraph(dataset);
  return planRouteFromCoordinates({
    sourcePoint,
    destinationPoint,
    algorithm: options?.algorithm || "A*",
    graph,
    walkingSpeedKmH: options?.walkingSpeedKmH || 4.0,
    maxSnapDistanceMeters: options?.maxSnapDistanceMeters,
  });
}
