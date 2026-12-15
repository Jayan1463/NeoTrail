import { SafetyFeatureDefinition } from "../safety-core/safetyFeatureTypes";

export const SAFETY_OPERATIONS_FEATURES: SafetyFeatureDefinition[] = [
  {
    id: "satellite_comm",
    title: "Satellite Emergency Communication",
    statusLabel: "Will be implemented later",
    description:
      "Provider interface for satellite messages with explicit availability and delivery receipts. Requires a configured, supported provider; delivery is never assumed.",
    iconName: "Satellite",
    category: "Satellite Uplink",
    order: 7,
    area: "safety-operations",
  },
  {
    id: "control_centre",
    title: "Trekking Control Centre",
    statusLabel: "Active",
    description:
      "Trekker-facing control centre for trip status and sourced weather, trail closure, and ranger reports. Unavailable or stale feeds are labelled clearly.",
    iconName: "Sliders",
    category: "Operations & Alerts",
    order: 10,
    area: "safety-operations",
  },
];
