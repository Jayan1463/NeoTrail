import { SafetyFeatureDefinition } from "../safety-core/safetyFeatureTypes";

export const EMERGENCY_NETWORK_FEATURES: SafetyFeatureDefinition[] = [
  {
    id: "sos_alert",
    title: "SOS Emergency Alert",
    statusLabel: "Will be implemented later",
    description:
      "One-tap SOS distress broadcaster formatted with real GPS coordinates, heading, and battery telemetry for first responder dispatch.",
    iconName: "ShieldAlert",
    category: "Emergency Dispatch",
    order: 4,
    area: "emergency-network",
  },
  {
    id: "emergency_contacts",
    title: "Emergency Contact Management",
    statusLabel: "Will be implemented later",
    description:
      "Designate primary, secondary, and mountain rescue contacts with automatic SMS notification templates and designated check-in thresholds.",
    iconName: "Users",
    category: "Safety Network",
    order: 5,
    area: "emergency-network",
  },
];
