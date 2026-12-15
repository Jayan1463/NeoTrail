import { SafetyFeatureDefinition } from "./safetyFeatureTypes";

export const ACTIVE_SAFETY_FEATURES: SafetyFeatureDefinition[] = [
  {
    id: "ble_nearby_alerts",
    title: "BLE Nearby Safety Alerts",
    statusLabel: "Active",
    description:
      "Scans for nearby TRAILGUARD distress services and broadcasts a privacy-limited GATT alert after five safety checks go unanswered.",
    iconName: "Radio",
    category: "Mesh Proximity",
    order: 6,
    area: "active-safety",
  },
  {
    id: "safety_checkins",
    title: "Safety Check-ins",
    statusLabel: "Active",
    description:
      "Monitors expected arrival and prolonged stops, repeats interactive notifications five times, pauses for saved rests, then starts BLE escalation.",
    iconName: "Clock",
    category: "Automated Monitoring",
    order: 9,
    area: "active-safety",
  },
];
