import { SafetyFeatureDefinition } from "../safety-core/safetyFeatureTypes";

export const TREK_TELEMETRY_FEATURES: SafetyFeatureDefinition[] = [
  {
    id: "gps_trek_tracking",
    title: "GPS Trek Tracking",
    statusLabel: "Active",
    description:
      "GPS trail recording with background permission, pause/resume, recovery, elevation gain, planned-path following and GPX export.",
    iconName: "Footprints",
    category: "Trail Telemetry",
    order: 3,
    area: "trek-telemetry",
  },
  {
    id: "battery_monitoring",
    title: "Battery and Connectivity Monitoring",
    statusLabel: "Will be implemented later",
    description:
      "Smart adaptive power governor that dynamically optimizes GPS polling frequency and displays cellular signal dead-zone warnings.",
    iconName: "BatteryCharging",
    category: "Hardware Diagnostics",
    order: 8,
    area: "trek-telemetry",
  },
];
