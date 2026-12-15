/**
 * TRAILGUARD Android: Comprehensive Data Models and Types
 */

export type TrailNodeType =
  "trailhead" | "junction" | "viewpoint" | "shelter" | "peak" | "lake";

export interface TrailNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  type: TrailNodeType;
  elevationMeters?: number;
  description?: string;
}

export type TrailStatus = "open" | "closed" | "restricted";
export type TrailDifficulty = "easy" | "moderate" | "strenuous";

export interface TrailSegment {
  id: string;
  name: string;
  startNodeId: string;
  endNodeId: string;
  distanceMeters: number;
  status: TrailStatus;
  statusReason?: string;
  difficulty: TrailDifficulty;
  bidirectional: boolean;
  /** Ordered coordinates [lat, lng] representing curved trail geometry */
  coordinates: [number, number][];
  startElevationMeters?: number;
  endElevationMeters?: number;
  elevationGainMeters?: number;
  elevationLossMeters?: number;
  slopePercent?: number;
  highway?: string;
  tracktype?: string;
  surface?: string;
  sacScale?: string;
  access?: {
    trekking: boolean;
    jeep: boolean;
    motorcycle: boolean;
    mountainBike: boolean;
  };
}

export interface TrailNetworkDataset {
  areaName: string;
  region: string;
  disclaimer?: string;
  nodes: TrailNode[];
  segments: TrailSegment[];
}

export type RoutingAlgorithm = "A*" | "Dijkstra";

export interface SearchStatistics {
  executionTimeMs: number;
  nodesEvaluated: number;
  queueOperations: number;
}

export interface RouteStep {
  segmentId: string;
  segmentName: string;
  fromNode: TrailNode;
  toNode: TrailNode;
  distanceMeters: number;
  difficulty: TrailDifficulty;
  status: TrailStatus;
  coordinates: [number, number][];
}

export type RouteStatus =
  "success" | "no_route" | "validation_error" | "out_of_bounds";

export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

export interface SnapResult {
  originalPoint: LatLngPoint;
  snappedNode: TrailNode;
  distanceMeters: number;
  isWithinThreshold: boolean;
  thresholdMeters: number;
  message: string;
}

export interface RouteResult {
  success: boolean;
  status: RouteStatus;
  message: string;
  algorithm: RoutingAlgorithm;
  pathNodeIds: string[];
  pathNodes: TrailNode[];
  pathSegments: TrailSegment[];
  steps: RouteStep[];
  totalDistanceMeters: number;
  totalDistanceKm: number;
  totalOptimizationCost?: number;
  optimizationCostUnit?: "meters" | "weighted_meters";
  estimatedDurationMinutes: number;
  walkingSpeedKmH: number;
  /** Ordered continuous route coordinates [lat, lng] */
  routeCoordinates: [number, number][];
  statistics: SearchStatistics;
  sourceSnap?: SnapResult;
  destinationSnap?: SnapResult;
}

export interface SavedRoute {
  id: string;
  name: string;
  startNodeId: string;
  startNodeName: string;
  destinationNodeId: string;
  destinationNodeName: string;
  totalDistanceMeters: number;
  totalDistanceKm: number;
  estimatedDurationMinutes: number;
  algorithm: RoutingAlgorithm | "OSRM" | "Off-trail";
  mode?: TravelMode;
  navigationSteps?: RealRouteStep[];
  createdAt: string;
  routeCoordinates: [number, number][];
  pathNodeIds: string[];
  stepsCount: number;
  sourceCoordinates?: LatLngPoint;
  destinationCoordinates?: LatLngPoint;
}

export interface GeocodingResult {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  description?: string;
  type?: string;
  isTrailNode?: boolean;
}

export type TerrainTransportationMode =
  "trekking" | "jeep" | "motorcycle" | "mountainBike";

export type TravelMode =
  | "driving"
  | "foot"
  | "bike"
  | "trekking"
  | "jeep"
  | "motorcycle"
  | "mountainBike";

export type RouteProfileType =
  | "shortest"
  | "easiest"
  | "balanced"
  | "vehicle"
  | "fastest"
  | "minimumAscent"
  | "minimumSteepness"
  | "custom";

export interface RouteSurfaceBreakdown {
  trailPercent: number;
  trackPercent: number;
  pavedPercent: number;
  roughPercent: number;
}

export interface TerrainRouteChoice {
  forestPercent?: number;
  samePathAs?: string;
  algorithmCheck?: {
    aStarCost: number;
    dijkstraCost: number;
    matched: boolean;
    aStar?: SearchStatistics;
    dijkstra?: SearchStatistics;
  };
  id: string;
  profileType: RouteProfileType;
  profileLabel: string;
  profileDescription: string;
  mode: TerrainTransportationMode;
  totalDistanceMeters: number;
  totalDistanceKm: number;
  totalOptimizationCost: number;
  optimizationCostUnit:
    | "weighted_meters"
    | "seconds"
    | "ascent_meters"
    | "max_grade_percent"
    | "meters";
  estimatedDurationMinutes: number;
  elevationGainMeters: number;
  elevationLossMeters: number;
  minElevationMeters: number;
  maxElevationMeters: number;
  averageSlopePercent: number;
  maxSlopePercent: number;
  difficultyClassification:
    "Easy" | "Moderate" | "Strenuous" | "Alpine Technical";
  difficultyExplanation: string;
  surfaceBreakdown: RouteSurfaceBreakdown;
  warnings: string[];
  routeCoordinates: [number, number][]; // [lat, lng]
  steps: RealRouteStep[];
  segmentIds: string[];
  isVehicleAccessible: boolean;
  snappedSourcePoint?: LatLngPoint;
  snappedDestinationPoint?: LatLngPoint;
  sourceSnapDistanceMeters?: number;
  destinationSnapDistanceMeters?: number;
}

export interface MultiRoutePlanningResult {
  searchStatistics?: SearchStatistics;
  success: boolean;
  status:
    | "success"
    | "no_route"
    | "out_of_bounds"
    | "mode_restricted"
    | "validation_error";
  message: string;
  selectedMode: TerrainTransportationMode;
  availableRoutes: TerrainRouteChoice[];
  activeRouteIndex: number;
  sourcePoint: LatLngPoint;
  destinationPoint: LatLngPoint;
  sourceName: string;
  destinationName: string;
  snappedSourcePoint?: LatLngPoint;
  snappedDestinationPoint?: LatLngPoint;
  sourceSnapDistanceMeters?: number;
  destinationSnapDistanceMeters?: number;
  coverageInfo?: {
    areaName: string;
    region: string;
    bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number };
  };
  datasetInfo?: {
    dem: string;
    trailNetwork: string;
  };
}

export interface RealRouteStep {
  index: number;
  instruction: string;
  maneuverType: string;
  maneuverModifier?: string;
  name: string;
  distanceMeters: number;
  durationSeconds: number;
  location: LatLngPoint;
}

export interface RealRouteResult {
  success: boolean;
  status:
    | "success"
    | "no_route"
    | "network_error"
    | "invalid_request"
    | "out_of_bounds"
    | "mode_restricted";
  message: string;
  totalDistanceMeters: number;
  totalDistanceKm: number;
  estimatedDurationMinutes: number;
  mode: TravelMode;
  routeCoordinates: [number, number][]; // [lat, lng]
  steps: RealRouteStep[];
  summary: string;
  sourcePoint: LatLngPoint;
  destinationPoint: LatLngPoint;
  sourceName: string;
  destinationName: string;
  routeSource?: "road" | "trail" | "offTrail";
  snappedSourcePoint?: LatLngPoint;
  snappedDestinationPoint?: LatLngPoint;
  sourceSnapDistanceMeters?: number;
  destinationSnapDistanceMeters?: number;
  // Terrain enrichment properties
  elevationGainMeters?: number;
  elevationLossMeters?: number;
  minElevationMeters?: number;
  maxElevationMeters?: number;
  averageSlopePercent?: number;
  maxSlopePercent?: number;
  difficultyClassification?:
    "Easy" | "Moderate" | "Strenuous" | "Alpine Technical";
  difficultyExplanation?: string;
  surfaceBreakdown?: RouteSurfaceBreakdown;
  warnings?: string[];
  alternativeRoutes?: TerrainRouteChoice[];
  activeRouteIndex?: number;
  isTerrainGraphRoute?: boolean;
}

export interface NavigationSessionState {
  isActive: boolean;
  currentStepIndex: number;
  remainingDistanceMeters: number;
  remainingDurationMinutes: number;
  estimatedArrivalTime: string;
  distanceToNextStepMeters: number;
  isOffRoute: boolean;
  isRerouting: boolean;
  lastKnownHeading?: number;
  lastKnownSpeedMs?: number;
  consecutiveOffRouteSamples?: number;
  progressMeters?: number;
  matchedSegmentIndex?: number;
  projectedLocation?: LatLngPoint;
  lastFixTimeMs?: number;
  lastFixLocation?: LatLngPoint;
  hasArrived?: boolean;
  distanceFromRouteMeters?: number;
}

export interface FutureFeatureItem {
  id: string;
  title: string;
  statusLabel: "Active" | "Will be implemented later";
  description: string;
  iconName: string;
  category: string;
}
