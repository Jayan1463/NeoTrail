import type { TrackPoint } from "../model/hike";
import type { TravelMode } from "../types/trail";

export type MapHandle = {
  center: (point: TrackPoint) => void;
  fit: (points: TrackPoint[]) => void;
};

export type TrailMapProps = {
  points?: TrackPoint[];
  routeStyle?: "solid" | "curved";
  terrainOverlay?: boolean;
  waypoints?: TrackPoint[];
  plannedPoints?: TrackPoint[];
  plannedSegmentStarts?: number[];
  segmentStarts?: number[];
  mapType?:
    "standard" | "satellite" | "hybrid" | "terrain" | "none" | "mutedStandard";
  onPoint?: (point: TrackPoint) => void;
  location?: boolean;
  travelMode?: TravelMode;
  hidePosition?: boolean;
  onFix?: (point: TrackPoint) => void;
  bottomPadding?: number;
};
