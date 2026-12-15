import AsyncStorage from "@react-native-async-storage/async-storage";
import { RouteProfileType } from "../../types/trail";
import {
  DEFAULT_WEIGHT_PROFILES,
  TerrainRoutingWeights,
} from "../routing/terrainRoutingEngine";
export interface TerrainSettings {
  version: 3;
  profile: RouteProfileType | "auto";
  weights: TerrainRoutingWeights;
  routingMode: "trail" | "offTrail";
  maximumOffTrailSlopePercent: number;
}
export const DEFAULT_TERRAIN_SETTINGS: TerrainSettings = {
  version: 3,
  profile: "auto",
  weights: { ...DEFAULT_WEIGHT_PROFILES.custom },
  routingMode: "offTrail",
  maximumOffTrailSlopePercent: 35,
};
export function validateTerrainSettings(raw: unknown): TerrainSettings {
  const candidate = raw as Omit<Partial<TerrainSettings>, "version"> & {
    version?: number;
  };
  if (!candidate || !["undefined", "number"].includes(typeof candidate.version))
    throw new Error("Invalid terrain settings document.");
  const s: Partial<TerrainSettings> =
    candidate.version === 1 || candidate.version === 2
      ? ({
          ...candidate,
          version: 3,
          routingMode: "offTrail",
          maximumOffTrailSlopePercent:
            candidate.maximumOffTrailSlopePercent ?? 35,
        } as Partial<TerrainSettings>)
      : (candidate as Partial<TerrainSettings>);
  if (
    s.version !== 3 ||
    !(
      s.profile === "auto" ||
      Object.hasOwn(DEFAULT_WEIGHT_PROFILES, String(s.profile))
    )
  )
    throw new Error("Invalid terrain settings version or objective.");
  const keys = Object.keys(
    DEFAULT_WEIGHT_PROFILES.custom,
  ) as (keyof TerrainRoutingWeights)[];
  if (
    !s.weights ||
    keys.some(
      (k) =>
        !Number.isFinite(s.weights![k]) ||
        s.weights![k] < 0 ||
        s.weights![k] > 10,
    ) ||
    keys.every((k) => s.weights![k] === 0)
  )
    throw new Error(
      "Weights must be between 0 and 10, with at least one above zero.",
    );
  if (!["trail", "offTrail"].includes(String(s.routingMode)))
    throw new Error("Select trail-network or off-trail routing.");
  if (
    !Number.isFinite(s.maximumOffTrailSlopePercent) ||
    s.maximumOffTrailSlopePercent! < 5 ||
    s.maximumOffTrailSlopePercent! > 80
  )
    throw new Error("Maximum off-trail slope must be between 5% and 80%.");
  return {
    version: 3,
    profile: s.profile!,
    weights: Object.fromEntries(
      keys.map((k) => [k, s.weights![k]]),
    ) as unknown as TerrainRoutingWeights,
    routingMode: s.routingMode!,
    maximumOffTrailSlopePercent: s.maximumOffTrailSlopePercent!,
  };
}
const KEY = "@neotrail/terrain-settings/v3";
const LEGACY_KEYS = [
  "@neotrail/terrain-settings/v2",
  "@neotrail/terrain-settings/v1",
];
export async function loadTerrainSettings(): Promise<TerrainSettings> {
  let raw = await AsyncStorage.getItem(KEY);
  for (const key of LEGACY_KEYS) {
    if (raw) break;
    raw = await AsyncStorage.getItem(key);
  }
  return raw
    ? validateTerrainSettings(JSON.parse(raw))
    : DEFAULT_TERRAIN_SETTINGS;
}
let writes: Promise<unknown> = Promise.resolve();
export function saveTerrainSettings(value: TerrainSettings): Promise<void> {
  const checked = validateTerrainSettings(value);
  const next = writes
    .catch(() => undefined)
    .then(() => AsyncStorage.setItem(KEY, JSON.stringify(checked)));
  writes = next;
  return next;
}
