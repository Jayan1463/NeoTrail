export type BleState =
  "unsupported" | "unauthorized" | "poweredOff" | "poweredOn" | "unknown";

export type NearbyAlertEvent = {
  payload: string;
  rssi?: number;
  receivedAt: number;
};

export type BleStateEvent = { state: BleState };

export type TrailguardBleModuleEvents = {
  onNearbyAlert: (params: NearbyAlertEvent) => void;
  onBleStateChanged: (params: BleStateEvent) => void;
};
