import { PermissionsAndroid, Platform } from "react-native";
import TrailguardBleModule from "../../../modules/trailguard-ble/src/TrailguardBleModule";
import { SafetyAlertReason } from "../safety/safetyTypes";

export interface BleDistressPayload {
  version: 1;
  alertId: string;
  tripId: string;
  reason: SafetyAlertReason;
  latitude: number;
  longitude: number;
  createdAt: number;
  expiresAt: number;
  reminderCount: number;
}

export interface NearbySafetyAlert extends BleDistressPayload {
  receivedAt: number;
  rssi?: number;
}

const listeners = new Set<(alert: NearbySafetyAlert) => void>();
let nativeSubscription: { remove(): void } | null = null;

function ensureEventBridge() {
  if (!TrailguardBleModule || nativeSubscription) return;
  nativeSubscription = TrailguardBleModule.addListener(
    "onNearbyAlert",
    (event) => {
      try {
        const parsed = JSON.parse(event.payload) as BleDistressPayload;
        if (
          parsed.version !== 1 ||
          typeof parsed.alertId !== "string" ||
          !Number.isFinite(parsed.latitude) ||
          !Number.isFinite(parsed.longitude) ||
          parsed.expiresAt <= Date.now()
        )
          return;
        const alert: NearbySafetyAlert = {
          ...parsed,
          receivedAt: event.receivedAt,
          rssi: event.rssi,
        };
        listeners.forEach((listener) => listener(alert));
      } catch {
        // Ignore malformed or non-TrailGuard GATT values.
      }
    },
  );
}

async function requestAndroidPermissions(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  if ((Platform.Version as number) < 31) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  const requiredPermissions = [
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
  ].filter(
    Boolean,
  ) as (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS][];
  const result = await PermissionsAndroid.requestMultiple(requiredPermissions);
  if (PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    ).catch(() => undefined);
  }
  return requiredPermissions.every(
    (permission) => result[permission] === PermissionsAndroid.RESULTS.GRANTED,
  );
}

export const bleRelay = {
  isNativeAvailable(): boolean {
    return Boolean(TrailguardBleModule);
  },

  async prepareAsync(): Promise<{ available: boolean; state: string }> {
    if (!TrailguardBleModule)
      return { available: false, state: "developmentBuildRequired" };
    const granted = await requestAndroidPermissions();
    if (!granted) return { available: false, state: "unauthorized" };
    ensureEventBridge();
    const state = await TrailguardBleModule.getStateAsync();
    return { available: state === "poweredOn", state };
  },

  async startReceivingAsync(): Promise<void> {
    const readiness = await this.prepareAsync();
    if (!readiness.available || !TrailguardBleModule)
      throw new Error(readiness.state === 'unknown' || readiness.state === 'resetting' ? 'Bluetooth is starting. Allow access, then try again.' : readiness.state === 'poweredOff' ? 'Turn on Bluetooth to use nearby alerts.' : readiness.state === 'unauthorized' ? 'Allow Bluetooth access for NeoTrail in Settings.' : 'Nearby Bluetooth alerts require a supported development build.');
    await TrailguardBleModule.startScanningAsync();
  },

  async stopReceivingAsync(): Promise<void> {
    await TrailguardBleModule?.stopScanningAsync();
  },

  async broadcastAsync(payload: BleDistressPayload): Promise<void> {
    const readiness = await this.prepareAsync();
    if (!readiness.available || !TrailguardBleModule)
      throw new Error(readiness.state === 'unknown' || readiness.state === 'resetting' ? 'Bluetooth is starting. Allow access, then try again.' : readiness.state === 'poweredOff' ? 'Turn on Bluetooth to use nearby alerts.' : readiness.state === 'unauthorized' ? 'Allow Bluetooth access for NeoTrail in Settings.' : 'Nearby Bluetooth alerts require a supported development build.');
    await TrailguardBleModule.startBroadcastingAsync(JSON.stringify(payload));
  },

  async stopBroadcastingAsync(): Promise<void> {
    await TrailguardBleModule?.stopBroadcastingAsync();
  },

  addNearbyAlertListener(
    listener: (alert: NearbySafetyAlert) => void,
  ): () => void {
    ensureEventBridge();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
