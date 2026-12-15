import { FutureFeatureItem } from "../../types/trail";
import { EMERGENCY_NETWORK_FEATURES } from "../emergency-network";
import { OFFLINE_NAVIGATION_FEATURES } from "../offline-navigation";
import { SAFETY_OPERATIONS_FEATURES } from "../safety-operations";
import { TREK_TELEMETRY_FEATURES } from "../trek-telemetry";
import { ACTIVE_SAFETY_FEATURES } from "./activeSafetyFeatures";
import { SafetyFeatureDefinition } from "./safetyFeatureTypes";

export const SAFETY_FEATURE_DEFINITIONS: SafetyFeatureDefinition[] = [
  ...OFFLINE_NAVIGATION_FEATURES,
  ...TREK_TELEMETRY_FEATURES,
  ...EMERGENCY_NETWORK_FEATURES,
  ...SAFETY_OPERATIONS_FEATURES,
  ...ACTIVE_SAFETY_FEATURES,
].sort((left, right) => left.order - right.order);

// Preserve the existing screen-facing shape; ownership metadata remains internal.
export const SAFETY_FEATURES: FutureFeatureItem[] =
  SAFETY_FEATURE_DEFINITIONS.map(
    ({ order: _order, area: _area, ...feature }) => feature,
  );
