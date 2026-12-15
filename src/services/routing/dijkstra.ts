/**
 * TRAILGUARD Android: Dijkstra Shortest-Path Planning Engine
 *
 * Implements uniform-cost graph search as a ground-truth baseline
 * to validate A* optimality across trekking trails.
 */

import { RouteResult, RoutingAlgorithm } from "../../types/trail";
import { TrailGraph } from "../graph/TrailGraph";
import { PriorityQueue } from "../graph/PriorityQueue";
import { reconstructPath, ParentPointer } from "./routeReconstruction";
import { RouteSearchOptions } from "./astar";

export function findRouteDijkstra(
  startNodeId: string,
  destinationNodeId: string,
  graph: TrailGraph,
  options: RouteSearchOptions = {},
): RouteResult {
  const startTime =
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const algorithm: RoutingAlgorithm = "Dijkstra";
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

  // 2. Data structures for Dijkstra
  const distances = new Map<string, number>();
  const cameFrom = new Map<string, ParentPointer>();
  const pq = new PriorityQueue<string>();
  const visited = new Set<string>();

  distances.set(startNodeId, 0);
  pq.enqueue(startNodeId, 0);

  let nodesEvaluated = 0;

  // 3. Search Loop
  while (!pq.isEmpty()) {
    const currentId = pq.dequeue()!;

    if (visited.has(currentId)) continue;
    visited.add(currentId);
    nodesEvaluated++;

    if (currentId === destinationNodeId) {
      const endTime =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const executionTimeMs = Number((endTime - startTime).toFixed(2));
      const totalDist = distances.get(destinationNodeId)!;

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
          queueOperations: pq.operationCount,
        },
        walkingSpeedKmH,
      );
    }

    const currentDist = distances.get(currentId)!;
    const neighbors = graph.getNeighbors(currentId);

    for (const edge of neighbors) {
      const neighborId = edge.targetNodeId;
      if (visited.has(neighborId)) continue;

      const newDist = currentDist + edge.distanceMeters;
      const existingDist = distances.has(neighborId)
        ? distances.get(neighborId)!
        : Infinity;

      if (newDist < existingDist) {
        distances.set(neighborId, newDist);
        cameFrom.set(neighborId, {
          parentNodeId: currentId,
          viaSegment: edge.segment,
        });
        pq.enqueue(neighborId, newDist);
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
      queueOperations: pq.operationCount,
    },
  };
}

export function findShortestPathDijkstra(
  arg1: any,
  arg2: any,
  arg3?: any,
  arg4?: any,
): RouteResult {
  if (
    arg1 instanceof TrailGraph ||
    (arg1 && typeof arg1.hasNode === "function")
  ) {
    return findRouteDijkstra(arg2, arg3, arg1, arg4);
  }
  return findRouteDijkstra(arg1, arg2, arg3, arg4);
}
