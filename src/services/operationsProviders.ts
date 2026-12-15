import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  OperationsProviders,
  SourceRecord,
  WeatherReport,
  TrailClosure,
  RangerWarning,
} from "../features/safety-operations/operations";
const KEY = "neotrail.operations-feeds.v1";
export interface RegionalFeeds {
  trailClosures?: SourceRecord<TrailClosure[]>;
  rangerWarnings?: SourceRecord<RangerWarning[]>;
}
export async function saveRegionalFeeds(value: RegionalFeeds) {
  if (
    !value ||
    typeof value !== "object" ||
    (!value.trailClosures && !value.rangerWarnings)
  )
    throw new Error("Import sourced trailClosures or rangerWarnings records.");
  await AsyncStorage.setItem(KEY, JSON.stringify(value));
}
export const operationsProviders: OperationsProviders = {
  weather: {
    id: "open-meteo",
    async load(context): Promise<SourceRecord<WeatherReport> | null> {
      if (
        !Number.isFinite(context.latitude) ||
        !Number.isFinite(context.longitude)
      )
        return null;
      const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${context.latitude}&longitude=${context.longitude}&current=temperature_2m,wind_speed_10m,weather_code&timeformat=unixtime`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error(`Weather HTTP ${response.status}`);
        const { current } = await response.json();
        if (
          !current ||
          !Number.isFinite(current.time) ||
          !Number.isFinite(current.temperature_2m) ||
          !Number.isFinite(current.wind_speed_10m)
        )
          return null;
        return {
          value: {
            summary: `Weather model · WMO code ${current.weather_code}`,
            temperatureC: current.temperature_2m,
            windKph: current.wind_speed_10m,
          },
          source: "Open-Meteo forecast model",
          sourceUrl: "https://open-meteo.com/",
          observedAt: new Date(current.time * 1000).toISOString(),
          retrievedAt: new Date().toISOString(),
        };
      } finally {
        clearTimeout(timer);
      }
    },
  },
  trailClosures: {
    id: "regional-closure-import",
    async load() {
      const raw = await AsyncStorage.getItem(KEY);
      return raw
        ? ((JSON.parse(raw) as RegionalFeeds).trailClosures ?? null)
        : null;
    },
  },
  rangerWarnings: {
    id: "regional-ranger-import",
    async load() {
      const raw = await AsyncStorage.getItem(KEY);
      return raw
        ? ((JSON.parse(raw) as RegionalFeeds).rangerWarnings ?? null)
        : null;
    },
  },
};
