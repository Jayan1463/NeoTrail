import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  AndroidNotificationVisibility,
} from "expo-notifications";
import { Platform } from "react-native";
import { NearbySafetyAlert } from "../ble/bleRelay";
import { DEFAULT_SAFETY_CONFIG, SafetyAlertReason } from "./safetyTypes";

export const SAFETY_CATEGORY = "TRAILGUARD_SAFETY_CHECK";
export const SAFETY_CHANNEL = "trailguard-safety";
export const SAFETY_ACTIONS = {
  OK: "TRAILGUARD_I_AM_OK",
  HELP: "TRAILGUARD_NEED_HELP",
  REST: "TRAILGUARD_RESTING",
} as const;

type SafetyActionHandler = (action: string, alertId?: string) => Promise<void>;
let safetyActionHandler: SafetyActionHandler | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function setSafetyActionHandler(handler: SafetyActionHandler) {
  safetyActionHandler = handler;
}

export async function configureSafetyNotifications(): Promise<boolean> {
  const permission = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  if (permission.status !== "granted") return false;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(SAFETY_CHANNEL, {
      name: "NeoTrail safety checks",
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 700, 250, 700],
      sound: "default",
      enableVibrate: true,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    });
  }
  await Notifications.setNotificationCategoryAsync(SAFETY_CATEGORY, [
    {
      identifier: SAFETY_ACTIONS.OK,
      buttonTitle: "I'm OK",
      options: { opensAppToForeground: true },
    },
    {
      identifier: SAFETY_ACTIONS.REST,
      buttonTitle: "Resting 15 min",
      options: { opensAppToForeground: true },
    },
    {
      identifier: SAFETY_ACTIONS.HELP,
      buttonTitle: "Need help",
      options: { opensAppToForeground: true, isDestructive: true },
    },
  ]);
  return true;
}

export async function scheduleSafetyAlertSequence(input: {
  alertId: string;
  reason: SafetyAlertReason;
  destinationName: string;
  now?: number;
}): Promise<{ notificationIds: string[]; escalationAt: number }> {
  const now = input.now ?? Date.now();
  const notificationIds: string[] = [];
  const reasonText =
    input.reason === "stationary"
      ? "NeoTrail detected no meaningful movement for 15 minutes."
      : input.reason === "overdue"
        ? `You have not reached ${input.destinationName} by the expected arrival time.`
        : "A manual safety check was started.";

  for (
    let index = 0;
    index < DEFAULT_SAFETY_CONFIG.maximumReminders;
    index += 1
  ) {
    const scheduledAt = now + index * DEFAULT_SAFETY_CONFIG.reminderIntervalMs;
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `NeoTrail safety check ${index + 1} of ${DEFAULT_SAFETY_CONFIG.maximumReminders}`,
        body: `${reasonText} Please respond. If all five checks are unanswered, a nearby BLE safety alert will start.`,
        sound: "default",
        categoryIdentifier: SAFETY_CATEGORY,
        data: { alertId: input.alertId, reason: input.reason },
      },
      trigger:
        index === 0
          ? null
          : {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: new Date(scheduledAt),
              channelId: SAFETY_CHANNEL,
            },
    });
    notificationIds.push(id);
  }
  return {
    notificationIds,
    escalationAt:
      now +
      (DEFAULT_SAFETY_CONFIG.maximumReminders - 1) *
        DEFAULT_SAFETY_CONFIG.reminderIntervalMs +
      60_000,
  };
}

export async function cancelSafetyNotifications(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined),
    ),
  );
}

export async function scheduleRestEndNotification(
  restId: string,
  label: string,
  plannedEndAt: number,
): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Rest time complete",
      body: `${label} has reached its planned end. Resume when the terrain and your condition are safe.`,
      sound: "default",
      data: { restId },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(plannedEndAt),
      channelId: SAFETY_CHANNEL,
    },
  });
}

export async function showNearbySafetyNotification(
  alert: NearbySafetyAlert,
): Promise<void> {
  const coordinates = `${alert.latitude.toFixed(5)}, ${alert.longitude.toFixed(5)}`;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Nearby trekker may need assistance",
      body: `An unanswered ${alert.reason} alert was received nearby. Last known position: ${coordinates}. Open NeoTrail and assess safely.`,
      sound: "default",
      data: { nearbyAlert: alert },
    },
    trigger: null,
  });
}

async function handleResponse(response: Notifications.NotificationResponse) {
  const alertId = response.notification.request.content.data?.alertId;
  if (safetyActionHandler)
    await safetyActionHandler(
      response.actionIdentifier,
      typeof alertId === "string" ? alertId : undefined,
    );
}

export function initializeNotificationResponseHandling(): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      void handleResponse(response);
    },
  );
  void Notifications.getLastNotificationResponseAsync().then((response) => {
    if (response) void handleResponse(response);
  });
  return () => subscription.remove();
}
