import { NativeModule, requireOptionalNativeModule } from "expo";

import { TrailguardBleModuleEvents } from "./TrailguardBle.types";

declare class TrailguardBleModule extends NativeModule<TrailguardBleModuleEvents> {
  getStateAsync(): Promise<string>;
  startScanningAsync(): Promise<void>;
  stopScanningAsync(): Promise<void>;
  startBroadcastingAsync(payload: string): Promise<void>;
  stopBroadcastingAsync(): Promise<void>;
}

export default requireOptionalNativeModule<TrailguardBleModule>(
  "TrailguardBle",
);
