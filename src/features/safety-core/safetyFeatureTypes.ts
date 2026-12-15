import { FutureFeatureItem } from "../../types/trail";

export type SafetyFeatureArea =
  | "offline-navigation"
  | "trek-telemetry"
  | "emergency-network"
  | "safety-operations"
  | "active-safety";

export interface SafetyFeatureDefinition extends FutureFeatureItem {
  order: number;
  area: SafetyFeatureArea;
}
