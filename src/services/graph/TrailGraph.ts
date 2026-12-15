/**
 * TRAILGUARD Android: Graph Topology Data Structure
 *
 * Constructs adjacency list representation of trekking trails.
 * Enforces segment exclusion for closed or restricted paths.
 */

import {
  TrailNode,
  TrailSegment,
  TrailNetworkDataset,
} from "../../types/trail";

export interface GraphEdge {
  targetNodeId: string;
  segment: TrailSegment;
  distanceMeters: number;
}

export class TrailGraph {
  private nodes: Map<string, TrailNode> = new Map();
  private adjacencyList: Map<string, GraphEdge[]> = new Map();
  private allSegments: TrailSegment[] = [];

  constructor(dataset: TrailNetworkDataset) {
    this.buildGraph(dataset);
  }

  private buildGraph(dataset: TrailNetworkDataset): void {
    // 1. Add and index all vertices
    for (const node of dataset.nodes) {
      this.nodes.set(node.id, node);
      this.adjacencyList.set(node.id, []);
    }

    this.allSegments = dataset.segments;

    // 2. Add edges with strict validation and hazard exclusion
    for (const segment of dataset.segments) {
      if (
        !this.nodes.has(segment.startNodeId) ||
        !this.nodes.has(segment.endNodeId)
      ) {
        console.warn(
          `Segment ${segment.id} references non-existent node endpoint.`,
        );
        continue;
      }

      if (segment.distanceMeters <= 0) {
        console.warn(
          `Segment ${segment.id} has invalid non-positive distance.`,
        );
        continue;
      }

      // Safety exclusion: Closed or restricted trails are strictly barred from graph
      if (segment.status === "closed" || segment.status === "restricted") {
        continue;
      }

      // Add forward edge
      this.adjacencyList.get(segment.startNodeId)!.push({
        targetNodeId: segment.endNodeId,
        segment,
        distanceMeters: segment.distanceMeters,
      });

      // Add reverse edge if bidirectional
      if (segment.bidirectional) {
        this.adjacencyList.get(segment.endNodeId)!.push({
          targetNodeId: segment.startNodeId,
          segment,
          distanceMeters: segment.distanceMeters,
        });
      }
    }
  }

  public getNode(id: string): TrailNode | undefined {
    return this.nodes.get(id);
  }

  public getAllNodes(): TrailNode[] {
    return Array.from(this.nodes.values());
  }

  public getAllSegments(): TrailSegment[] {
    return this.allSegments;
  }

  public getNeighbors(nodeId: string): GraphEdge[] {
    return this.adjacencyList.get(nodeId) || [];
  }

  public hasNode(nodeId: string): boolean {
    return this.nodes.has(nodeId);
  }
}
