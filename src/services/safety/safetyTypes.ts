import { LatLngPoint } from "../../types/trail";

export type SafetyAlertReason = "overdue" | "stationary" | "manual";

export interface SafetyLocationSample extends LatLngPoint {
  timestamp: number;
  accuracyMeters?: number | null;
}

export interface RestStop {
  id: string;
  location: LatLngPoint;
  label: string;
  startedAt: number;
  plannedEndAt: number;
  endNotificationId?: string;
  endedAt?: number;
}

export interface SafetyAlertState {
  id: string;
  reason: SafetyAlertReason;
  startedAt: number;
  escalationAt: number;
  notificationIds: string[];
  acknowledgedAt?: number;
  bleEscalatedAt?: number;
}

export interface TripSafetySession {
  id: string;
  active: boolean;
  destination: LatLngPoint;
  destinationName: string;
  plannedArrivalAt: number;
  originalPlannedArrivalAt: number;
  startedAt: number;
  stationaryAnchor: SafetyLocationSample;
  lastLocation: SafetyLocationSample;
  rests: RestStop[];
  currentAlert?: SafetyAlertState;
  suppressAlertsUntil?: number;
  completedAt?: number;
  completionReason?: "arrived" | "ended";
}

export interface SafetyMonitorConfig {
  arrivalRadiusMeters: number;
  stationaryRadiusMeters: number;
  stationaryThresholdMs: number;
  overdueGraceMs: number;
  acknowledgementSnoozeMs: number;
  reminderIntervalMs: number;
  maximumReminders: number;
}

export const DEFAULT_SAFETY_CONFIG: SafetyMonitorConfig = {
  arrivalRadiusMeters: 45,
  stationaryRadiusMeters: 35,
  stationaryThresholdMs: 15 * 60_000,
  overdueGraceMs: 5 * 60_000,
  acknowledgementSnoozeMs: 15 * 60_000,
  reminderIntervalMs: 2 * 60_000,
  maximumReminders: 5,
};

export interface SafetyEvaluation {
  session: TripSafetySession;
  reachedDestination: boolean;
  triggerReason?: Exclude<SafetyAlertReason, "manual">;
  shouldEscalateBle: boolean;
}
