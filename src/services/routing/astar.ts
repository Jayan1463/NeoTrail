/**
 * TRAILGUARD Android: A* Shortest-Path Planning Engine
 *
 * Employs an admissible geographic Haversine distance heuristic
 * to guarantee shortest connected path across approved trekking trails.
 */

import { RouteResult, RoutingAlgorithm } from "../../types/trail";
import { TrailGraph } from "../graph/TrailGraph";
import { PriorityQueue } from "../graph/PriorityQueue";
import { haversineDistanceMeters } from "../gis/haversine";
import { reconstructPath, ParentPointer } from "./routeReconstruction";

export interface RouteSearchOptions {
  walkingSpeedKmH?: number;
}

export function findRouteAStar(
  startNodeId: string,
  destinationNodeId: string,
  graph: TrailGraph,
  options: RouteSearchOptions = {},
): RouteResult {
  const startTime =
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const algorithm: RoutingAlgorithm = "A*";
  const { walkingSpeedKmH = 4.0 } = options;

  // 1. Endpoint Validation
  if (!graph.hasNode(startNodeId) || !graph.hasNode(destinationNodeId)) {
    return {
      success: false,
      status: "validation_error",
      message: `Invalid waypoint: Start (${startNodeId}) or Destination (${destinationNodeId}) does not exist.`,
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
    };
  }

  if (startNodeId === destinationNodeId) {
    return {
      success: false,
      status: "validation_error",
      message:
        "Start and destination waypoints are identical. Please choose distinct locations.",
      algorithm,
      pathNodeIds: [startNodeId],
      pathNodes: [graph.getNode(startNodeId)!],
      pathSegments: [],
      steps: [],
      totalDistanceMeters: 0,
      totalDistanceKm: 0,
      estimatedDurationMinutes: 0,
      walkingSpeedKmH,
      routeCoordinates: [],
      statistics: { executionTimeMs: 0, nodesEvaluated: 0, queueOperations: 0 },
    };
  }

  const destNode = graph.getNode(destinationNodeId)!;

  // 2. Data structures for A*
  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  const cameFrom = new Map<string, ParentPointer>();
  const openSet = new PriorityQueue<string>();
  const closedSet = new Set<string>();

  gScore.set(startNodeId, 0);

  const startNode = graph.getNode(startNodeId)!;
  const initialH = haversineDistanceMeters(
    startNode.lat,
    startNode.lng,
    destNode.lat,
    destNode.lng,
  );
  fScore.set(startNodeId, initialH);
  openSet.enqueue(startNodeId, initialH);

  let nodesEvaluated = 0;

  // 3. Search Loop
  while (!openSet.isEmpty()) {
    const currentId = openSet.dequeue()!;
    nodesEvaluated++;

    if (currentId === destinationNodeId) {
      const endTime =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const executionTimeMs = Number((endTime - startTime).toFixed(2));
      const totalDist = gScore.get(destinationNodeId)!;

      return reconstructPath(
        startNodeId,
        destinationNodeId,
        cameFrom,
        graph,
        algorithm,
        totalDist,
        {
          executionTimeMs,
          nodesEvaluated,
          queueOperations: openSet.operationCount,
        },
        walkingSpeedKmH,
      );
    }

    closedSet.add(currentId);
    const currentG = gScore.get(currentId)!;
    const neighbors = graph.getNeighbors(currentId);

    for (const edge of neighbors) {
      const neighborId = edge.targetNodeId;
      if (closedSet.has(neighborId)) continue;

      const tentativeG = currentG + edge.distanceMeters;
      const existingG = gScore.has(neighborId)
        ? gScore.get(neighborId)!
        : Infinity;

      if (tentativeG < existingG) {
        cameFrom.set(neighborId, {
          parentNodeId: currentId,
          viaSegment: edge.segment,
        });
        gScore.set(neighborId, tentativeG);

        const neighborNode = graph.getNode(neighborId)!;
        const h = haversineDistanceMeters(
          neighborNode.lat,
          neighborNode.lng,
          destNode.lat,
          destNode.lng,
        );
        const f = tentativeG + h;
        fScore.set(neighborId, f);

        openSet.enqueue(neighborId, f);
      }
    }
  }

  // Destination unreachable
  const endTime =
    typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    success: false,
    status: "no_route",
    message: `Destination waypoint "${destNode.name}" is unreachable via approved open trails.`,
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
    statistics: {
      executionTimeMs: Number((endTime - startTime).toFixed(2)),
      nodesEvaluated,
      queueOperations: openSet.operationCount,
    },
  };
}

export function findShortestPathAStar(
  arg1: any,
  arg2: any,
  arg3?: any,
  arg4?: any,
): RouteResult {
  if (
    arg1 instanceof TrailGraph ||
    (arg1 && typeof arg1.hasNode === "function")
  ) {
    return findRouteAStar(arg2, arg3, arg1, arg4);
  }
  return findRouteAStar(arg1, arg2, arg3, arg4);
}
