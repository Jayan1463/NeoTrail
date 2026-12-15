/**
 * TRAILGUARD Android: Route Reconstruction Engine
 *
 * Backtracks from destination through parent pointers to assemble
 * continuous coordinates, trail segments, and step-by-step waypoints.
 */

import {
  TrailNode,
  TrailSegment,
  RouteStep,
  RouteResult,
  RoutingAlgorithm,
  SearchStatistics,
} from "../../types/trail";
import { TrailGraph } from "../graph/TrailGraph";

export interface ParentPointer {
  parentNodeId: string;
  viaSegment: TrailSegment;
}

export function reconstructPath(
  startNodeId: string,
  destinationNodeId: string,
  cameFrom: Map<string, ParentPointer>,
  graph: TrailGraph,
  algorithm: RoutingAlgorithm,
  totalDistanceMeters: number,
  statistics: SearchStatistics,
  walkingSpeedKmH: number = 4.0,
): RouteResult {
  const pathNodeIds: string[] = [destinationNodeId];
  const pathSegments: TrailSegment[] = [];

  let curr = destinationNodeId;
  while (curr !== startNodeId) {
    const parentInfo = cameFrom.get(curr);
    if (!parentInfo) {
      throw new Error(
        `Path reconstruction broken between ${startNodeId} and ${destinationNodeId}`,
      );
    }
    pathSegments.unshift(parentInfo.viaSegment);
    curr = parentInfo.parentNodeId;
    pathNodeIds.unshift(curr);
  }

  // Map node IDs to full objects
  const pathNodes: TrailNode[] = pathNodeIds.map((id) => graph.getNode(id)!);

  // Assemble continuous coordinate path
  const routeCoordinates: [number, number][] = [];
  const steps: RouteStep[] = [];

  for (let i = 0; i < pathSegments.length; i++) {
    const segment = pathSegments[i];
    const fromNode = pathNodes[i];
    const toNode = pathNodes[i + 1];

    // Determine direction of segment coordinates
    let segCoords = [...segment.coordinates];
    const [firstLat, firstLng] = segCoords[0];
    const distFromStart = Math.hypot(
      firstLat - fromNode.lat,
      firstLng - fromNode.lng,
    );
    const distFromEnd = Math.hypot(
      firstLat - toNode.lat,
      firstLng - toNode.lng,
    );

    if (distFromEnd < distFromStart) {
      segCoords.reverse();
    }

    // Append without duplicating junction points
    if (routeCoordinates.length === 0) {
      routeCoordinates.push(...segCoords);
    } else {
      routeCoordinates.push(...segCoords.slice(1));
    }

    steps.push({
      segmentId: segment.id,
      segmentName: segment.name,
      fromNode,
      toNode,
      distanceMeters: segment.distanceMeters,
      difficulty: segment.difficulty,
      status: segment.status,
      coordinates: segCoords,
    });
  }

  const totalDistanceKm = Number((totalDistanceMeters / 1000).toFixed(2));
  const estimatedDurationMinutes = Math.round(
    (totalDistanceKm / walkingSpeedKmH) * 60,
  );

  return {
    success: true,
    status: "success",
    message: `Shortest suitable route planned via ${algorithm} (${totalDistanceKm} km).`,
    algorithm,
    pathNodeIds,
    pathNodes,
    pathSegments,
    steps,
    totalDistanceMeters,
    totalDistanceKm,
    estimatedDurationMinutes,
    walkingSpeedKmH,
    routeCoordinates,
    statistics,
  };
}
