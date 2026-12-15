import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { bleRelay } from "../ble/bleRelay";
import {
  cancelSafetyNotifications,
  configureSafetyNotifications,
  SAFETY_ACTIONS,
  scheduleRestEndNotification,
  scheduleSafetyAlertSequence,
  setSafetyActionHandler,
  showNearbySafetyNotification,
} from "./notificationService";
import {
  createTripSafetySession,
  evaluateSafetyLocation,
} from "./safetyEngine";
import {
  DEFAULT_SAFETY_CONFIG,
  RestStop,
  SafetyAlertReason,
  SafetyLocationSample,
  TripSafetySession,
} from "./safetyTypes";

const STORAGE_KEY = "@neotrail/active-safety-session/v1";
export const SAFETY_LOCATION_TASK = "trailguard-background-safety-location";
const sessionListeners = new Set<(session: TripSafetySession | null) => void>();
let mutationQueue: Promise<unknown> = Promise.resolve();

function notifySession(session: TripSafetySession | null) {
  sessionListeners.forEach((listener) => listener(session));
}

async function readSession(): Promise<TripSafetySession | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TripSafetySession;
  } catch {
    return null;
  }
}

async function writeSession(session: TripSafetySession | null): Promise<void> {
  if (session) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else await AsyncStorage.removeItem(STORAGE_KEY);
  notifySession(session);
}

function serializeMutation<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function beginAlert(
  session: TripSafetySession,
  reason: SafetyAlertReason,
): Promise<TripSafetySession> {
  const now = Date.now();
  const alertId = `alert-${now}-${Math.random().toString(36).slice(2, 8)}`;
  const schedule = await scheduleSafetyAlertSequence({
    alertId,
    reason,
    destinationName: session.destinationName,
    now,
  }).catch(() => ({
    notificationIds: [],
    escalationAt:
      now +
      (DEFAULT_SAFETY_CONFIG.maximumReminders - 1) *
        DEFAULT_SAFETY_CONFIG.reminderIntervalMs +
      60_000,
  }));
  return {
    ...session,
    currentAlert: {
      id: alertId,
      reason,
      startedAt: now,
      escalationAt: schedule.escalationAt,
      notificationIds: schedule.notificationIds,
    },
  };
}

async function escalateBle(
  session: TripSafetySession,
): Promise<TripSafetySession> {
  const alert = session.currentAlert;
  if (!alert || alert.acknowledgedAt || alert.bleEscalatedAt) return session;
  await bleRelay.broadcastAsync({
    version: 1,
    alertId: alert.id,
    tripId: session.id,
    reason: alert.reason,
    latitude: Number(session.lastLocation.latitude.toFixed(6)),
    longitude: Number(session.lastLocation.longitude.toFixed(6)),
    createdAt: Date.now(),
    expiresAt: Date.now() + 60 * 60_000,
    reminderCount: DEFAULT_SAFETY_CONFIG.maximumReminders,
  });
  return {
    ...session,
    currentAlert: { ...alert, bleEscalatedAt: Date.now() },
  };
}

export async function processSafetyLocation(
  sample: SafetyLocationSample,
): Promise<void> {
  await serializeMutation(async () => {
    let session = await readSession();
    if (!session?.active) return;
    const evaluation = evaluateSafetyLocation(session, sample);
    session = evaluation.session;

    if (evaluation.reachedDestination) {
      await cancelSafetyNotifications(
        session.currentAlert?.notificationIds ?? [],
      );
      await cancelSafetyNotifications(
        session.rests.flatMap((rest) =>
          rest.endNotificationId ? [rest.endNotificationId] : [],
        ),
      );
      await bleRelay.stopBroadcastingAsync().catch(() => undefined);
      await bleRelay.stopReceivingAsync().catch(() => undefined);
      await writeSession(session);
      await stopBackgroundLocationTask();
      return;
    }

    if (evaluation.triggerReason)
      session = await beginAlert(session, evaluation.triggerReason);
    if (evaluation.shouldEscalateBle) {
      try {
        session = await escalateBle(session);
      } catch {
        // The persisted alert remains pending so a later location wake can retry BLE.
      }
    }
    await writeSession(session);
  });
}

async function stopBackgroundLocationTask() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(SAFETY_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(SAFETY_LOCATION_TASK);
    }
  } catch {
    // The session can still end even when the OS task has already disappeared.
  }
}

export async function startTripSafetyMonitoring(input: {
  destination: { latitude: number; longitude: number };
  destinationName: string;
  estimatedDurationMinutes: number;
  initialLocation: { latitude: number; longitude: number };
}): Promise<{ session: TripSafetySession; warnings: string[] }> {
  return serializeMutation(async () => {
    const warnings: string[] = [];
    const now = Date.now();
    const session = createTripSafetySession({
      ...input,
      initialLocation: { ...input.initialLocation, timestamp: now },
      now,
    });
    const notificationsReady = await configureSafetyNotifications().catch(
      () => false,
    );
    if (!notificationsReady)
      warnings.push(
        "Notification permission is disabled; safety checks cannot be shown.",
      );

    const foreground = await Location.requestForegroundPermissionsAsync();
    let backgroundGranted = false;
    if (foreground.status === "granted") {
      const background =
        await Location.requestBackgroundPermissionsAsync().catch(() => null);
      backgroundGranted = background?.status === "granted";
    }
    if (!backgroundGranted)
      warnings.push(
        "Background location is disabled; monitoring is limited while NeoTrail is not active.",
      );

    try {
      await bleRelay.startReceivingAsync();
    } catch {
      warnings.push(
        "BLE nearby relay is unavailable until Bluetooth and its permissions are enabled in the development build.",
      );
    }

    if (
      backgroundGranted &&
      !(await Location.hasStartedLocationUpdatesAsync(SAFETY_LOCATION_TASK))
    ) {
      await Location.startLocationUpdatesAsync(SAFETY_LOCATION_TASK, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 60_000,
        distanceInterval: 20,
        deferredUpdatesDistance: 30,
        deferredUpdatesInterval: 60_000,
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.Fitness,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "NeoTrail safety monitoring",
          notificationBody:
            "Monitoring progress, arrival time and nearby BLE safety alerts.",
          notificationColor: "#166534",
          killServiceOnDestroy: false,
        },
      });
    }
    await writeSession(session);
    return { session, warnings };
  });
}

export async function stopTripSafetyMonitoring(
  reason: "arrived" | "ended" = "ended",
): Promise<void> {
  await serializeMutation(async () => {
    const session = await readSession();
    if (session?.currentAlert)
      await cancelSafetyNotifications(session.currentAlert.notificationIds);
    if (session)
      await cancelSafetyNotifications(
        session.rests.flatMap((rest) =>
          rest.endNotificationId ? [rest.endNotificationId] : [],
        ),
      );
    if (session?.active || session?.currentAlert) {
      await bleRelay.stopBroadcastingAsync().catch(() => undefined);
      await bleRelay.stopReceivingAsync().catch(() => undefined);
    }
    await stopBackgroundLocationTask();
    if (session)
      await writeSession({
        ...session,
        active: false,
        completionReason: reason,
        completedAt: Date.now(),
      });
    else await writeSession(null);
  });
}

export async function addRestStop(input: {
  durationMinutes: number;
  location: { latitude: number; longitude: number };
  label?: string;
}): Promise<RestStop> {
  return serializeMutation(async () => {
    const session = await readSession();
    if (!session?.active)
      throw new Error("Start navigation before adding a rest.");
    const now = Date.now();
    const durationMinutes = Math.max(
      1,
      Math.min(240, Math.round(input.durationMinutes)),
    );
    const rest: RestStop = {
      id: `rest-${now}`,
      location: input.location,
      label: input.label?.trim() || `Rest ${session.rests.length + 1}`,
      startedAt: now,
      plannedEndAt: now + durationMinutes * 60_000,
    };
    await cancelSafetyNotifications(
      session.rests.flatMap((item) =>
        !item.endedAt && item.endNotificationId ? [item.endNotificationId] : [],
      ),
    );
    rest.endNotificationId = await scheduleRestEndNotification(
      rest.id,
      rest.label,
      rest.plannedEndAt,
    ).catch(() => undefined);
    if (session.currentAlert)
      await cancelSafetyNotifications(session.currentAlert.notificationIds);
    await bleRelay.stopBroadcastingAsync().catch(() => undefined);
    const next: TripSafetySession = {
      ...session,
      plannedArrivalAt: session.plannedArrivalAt + durationMinutes * 60_000,
      stationaryAnchor: { ...session.lastLocation, timestamp: now },
      currentAlert: undefined,
      suppressAlertsUntil: rest.plannedEndAt,
      rests: [
        ...session.rests.map((item) =>
          item.endedAt ? item : { ...item, endedAt: now },
        ),
        rest,
      ],
    };
    await writeSession(next);
    return rest;
  });
}

export async function endCurrentRest(): Promise<void> {
  await serializeMutation(async () => {
    const session = await readSession();
    if (!session?.active) return;
    const now = Date.now();
    const ending = session.rests.find(
      (rest) => !rest.endedAt && rest.plannedEndAt > now,
    );
    if (ending?.endNotificationId)
      await Notifications.cancelScheduledNotificationAsync(
        ending.endNotificationId,
      ).catch(() => undefined);
    const rests = session.rests.map((rest) =>
      !rest.endedAt && rest.plannedEndAt > now
        ? { ...rest, endedAt: now }
        : rest,
    );
    await writeSession({
      ...session,
      rests,
      suppressAlertsUntil: now,
      stationaryAnchor: { ...session.lastLocation, timestamp: now },
    });
  });
}

export async function handleSafetyNotificationAction(
  action: string,
  alertId?: string,
): Promise<void> {
  await serializeMutation(async () => {
    let session = await readSession();
    if (
      !session?.active ||
      !session.currentAlert ||
      (alertId && session.currentAlert.id !== alertId)
    )
      return;
    if (action === SAFETY_ACTIONS.HELP) {
      session = await escalateBle(session);
      await writeSession(session);
      return;
    }
    if (action === SAFETY_ACTIONS.REST) {
      const now = Date.now();
      const rest: RestStop = {
        id: `rest-${now}`,
        location: session.lastLocation,
        label: "Notification rest",
        startedAt: now,
        plannedEndAt: now + 15 * 60_000,
      };
      rest.endNotificationId = await scheduleRestEndNotification(
        rest.id,
        rest.label,
        rest.plannedEndAt,
      ).catch(() => undefined);
      await cancelSafetyNotifications(session.currentAlert.notificationIds);
      await bleRelay.stopBroadcastingAsync().catch(() => undefined);
      session = {
        ...session,
        plannedArrivalAt: session.plannedArrivalAt + 15 * 60_000,
        rests: [...session.rests, rest],
        stationaryAnchor: { ...session.lastLocation, timestamp: now },
        currentAlert: undefined,
        suppressAlertsUntil: rest.plannedEndAt,
      };
      await writeSession(session);
      return;
    }
    if (action === SAFETY_ACTIONS.OK) {
      await cancelSafetyNotifications(session.currentAlert.notificationIds);
      await bleRelay.stopBroadcastingAsync().catch(() => undefined);
      const now = Date.now();
      session = {
        ...session,
        currentAlert: undefined,
        suppressAlertsUntil:
          now + DEFAULT_SAFETY_CONFIG.acknowledgementSnoozeMs,
        stationaryAnchor: { ...session.lastLocation, timestamp: now },
      };
      await writeSession(session);
    }
  });
}

export function initializeTripSafetyServices(): () => void {
  setSafetyActionHandler(handleSafetyNotificationAction);
  const removeNearby = bleRelay.addNearbyAlertListener((alert) => {
    void showNearbySafetyNotification(alert);
  });
  return removeNearby;
}

export const tripSafetyMonitor = {
  start: startTripSafetyMonitoring,
  stop: stopTripSafetyMonitoring,
  processLocation: processSafetyLocation,
  addRest: addRestStop,
  endRest: endCurrentRest,
  getSession: readSession,
  subscribe(listener: (session: TripSafetySession | null) => void): () => void {
    sessionListeners.add(listener);
    void readSession().then(listener);
    return () => sessionListeners.delete(listener);
  },
  triggerManualAlert: async () =>
    serializeMutation(async () => {
      let session = await readSession();
      if (!session?.active) throw new Error("No active trip safety session.");
      if (!session.currentAlert) session = await beginAlert(session, "manual");
      await writeSession(session);
    }),
};

// Notification response identifiers are exported by expo-notifications; referencing the
// default identifier here documents that tapping the notification body opens the app but
// does not silently count as an acknowledgement.
void Notifications.DEFAULT_ACTION_IDENTIFIER;
