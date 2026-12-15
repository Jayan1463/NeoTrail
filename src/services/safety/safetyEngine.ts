import { navigationEngine } from "../navigation/navigationEngine";
import {
  DEFAULT_SAFETY_CONFIG,
  SafetyEvaluation,
  SafetyLocationSample,
  SafetyMonitorConfig,
  TripSafetySession,
} from "./safetyTypes";

export function createTripSafetySession(input: {
  destination: { latitude: number; longitude: number };
  destinationName: string;
  estimatedDurationMinutes: number;
  initialLocation: SafetyLocationSample;
  now?: number;
}): TripSafetySession {
  const now = input.now ?? Date.now();
  const durationMs = Math.max(1, input.estimatedDurationMinutes) * 60_000;
  return {
    id: `trip-${now}-${Math.random().toString(36).slice(2, 9)}`,
    active: true,
    destination: input.destination,
    destinationName: input.destinationName,
    plannedArrivalAt: now + durationMs,
    originalPlannedArrivalAt: now + durationMs,
    startedAt: now,
    stationaryAnchor: input.initialLocation,
    lastLocation: input.initialLocation,
    rests: [],
  };
}

export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  return navigationEngine.calculateDistanceMeters(
    a.latitude,
    a.longitude,
    b.latitude,
    b.longitude,
  );
}

export function evaluateSafetyLocation(
  previous: TripSafetySession,
  sample: SafetyLocationSample,
  now = sample.timestamp,
  config: SafetyMonitorConfig = DEFAULT_SAFETY_CONFIG,
): SafetyEvaluation {
  const session: TripSafetySession = { ...previous, lastLocation: sample };
  if (!session.active) {
    return { session, reachedDestination: false, shouldEscalateBle: false };
  }

  if (
    distanceMeters(sample, session.destination) <= config.arrivalRadiusMeters
  ) {
    return {
      session: {
        ...session,
        active: false,
        completedAt: now,
        completionReason: "arrived",
      },
      reachedDestination: true,
      shouldEscalateBle: false,
    };
  }

  const activeRest = session.rests.find(
    (rest) => !rest.endedAt && now < rest.plannedEndAt,
  );
  if (activeRest) {
    session.stationaryAnchor = sample;
    return { session, reachedDestination: false, shouldEscalateBle: false };
  }

  const expiredRest = session.rests.find(
    (rest) => !rest.endedAt && now >= rest.plannedEndAt,
  );
  if (expiredRest) {
    session.rests = session.rests.map((rest) =>
      rest.id === expiredRest.id
        ? { ...rest, endedAt: rest.plannedEndAt }
        : rest,
    );
    session.stationaryAnchor = sample;
  }

  const movementRadius = Math.max(
    config.stationaryRadiusMeters,
    Math.min(100, sample.accuracyMeters ?? 0),
    Math.min(100, session.stationaryAnchor.accuracyMeters ?? 0),
  );
  const movedMeters = distanceMeters(sample, session.stationaryAnchor);
  if (movedMeters > movementRadius) session.stationaryAnchor = sample;

  const isSuppressed = (session.suppressAlertsUntil ?? 0) > now;
  const accurateEnough = (sample.accuracyMeters ?? 0) <= 100;
  const stationary =
    accurateEnough &&
    movedMeters <= movementRadius &&
    now - session.stationaryAnchor.timestamp >= config.stationaryThresholdMs;
  const overdue = now >= session.plannedArrivalAt + config.overdueGraceMs;

  const shouldEscalateBle = Boolean(
    session.currentAlert &&
    !session.currentAlert.acknowledgedAt &&
    !session.currentAlert.bleEscalatedAt &&
    now >= session.currentAlert.escalationAt,
  );

  return {
    session,
    reachedDestination: false,
    triggerReason:
      !isSuppressed && !session.currentAlert
        ? stationary
          ? "stationary"
          : overdue
            ? "overdue"
            : undefined
        : undefined,
    shouldEscalateBle,
  };
}
