import { LatLngPoint } from "./trail";

export interface DEMBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface DEMDimensions {
  rows: number;
  cols: number;
}

export interface DEMDatasetHeader {
  dataset: string;
  source: string;
  crs: string;
  bounds: DEMBounds;
  dimensions: DEMDimensions;
  resolutionMeters: number;
  verticalAccuracyMeters: number;
  nodataValue: number;
  elevations: number[][];
}

export interface PointElevationResult {
  coordinate: LatLngPoint;
  elevationMeters: number | null;
  isInsideCoverage: boolean;
  landmarkName?: string;
}

export interface ElevationProfilePoint {
  distanceMeters: number;
  elevationMeters: number;
  coordinate: LatLngPoint;
  slopePercent?: number;
}

export interface SlopeAnalysis {
  gradePercent: number;
  angleDegrees: number;
  category: "flat" | "gentle" | "moderate" | "steep" | "severe";
}

export interface TerrainSummary {
  hasCoverage: boolean;
  coveragePercent: number;
  minElevationMeters: number;
  maxElevationMeters: number;
  elevationGainMeters: number;
  elevationLossMeters: number;
  averageSlopePercent: number;
  maxSlopePercent: number;
  profilePoints: ElevationProfilePoint[];
  studyAreaName: string;
  datasetName: string;
  boundsDescription: string;
}
