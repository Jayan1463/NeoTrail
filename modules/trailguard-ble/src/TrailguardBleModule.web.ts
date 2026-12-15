import { registerWebModule, NativeModule } from "expo";

import { TrailguardBleModuleEvents } from "./TrailguardBle.types";

class TrailguardBleModule extends NativeModule<TrailguardBleModuleEvents> {
  async getStateAsync() {
    return "unsupported";
  }
  async startScanningAsync() {
    throw new Error("BLE is unavailable on web.");
  }
  async stopScanningAsync() {}
  async startBroadcastingAsync() {
    throw new Error("BLE is unavailable on web.");
  }
  async stopBroadcastingAsync() {}
}

export default registerWebModule(TrailguardBleModule, "TrailguardBleModule");
