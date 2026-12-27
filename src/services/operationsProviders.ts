import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  OperationsProviders,
  SourceRecord,
  WeatherReport,
  TrailClosure,
  RangerWarning,
} from "../features/safety-operations/operations";
export function weatherLabel(code: number) {
  if (code === 0) return "Clear";
  if ([1, 2, 3].includes(code))
    return ["", "Mostly clear", "Partly cloudy", "Overcast"][code];
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55].includes(code)) return "Drizzle";
  if ([56, 57, 66, 67].includes(code)) return "Freezing precipitation";
  if ([61, 63, 65, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Unknown conditions";
}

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
          `https://api.open-meteo.com/v1/forecast?latitude=${context.latitude}&longitude=${context.longitude}&current=temperature_2m,wind_speed_10m,weather_code&hourly=precipitation_probability,precipitation&forecast_days=2&timeformat=unixtime`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error(`Weather HTTP ${response.status}`);
        const { current, hourly } = await response.json();
        if (
          !current ||
          !Number.isFinite(current.time) ||
          !Number.isFinite(current.temperature_2m) ||
          !Number.isFinite(current.wind_speed_10m)
        )
          return null;
        // Hourly totals describe the interval ending at the given timestamp.
        const end = (Math.floor(current.time / 3600) + 1) * 3600;
        const slot = hourly?.time?.indexOf(end);
        const probability = hourly?.precipitation_probability?.[slot];
        const amount = hourly?.precipitation?.[slot];
        return {
          value: {
            ...(Number.isFinite(probability) &&
            probability >= 0 &&
            probability <= 100 &&
            Number.isFinite(amount) &&
            amount >= 0
              ? {
                  precipitation: {
                    probability,
                    mm: amount,
                    endsAt: end * 1000,
                  },
                }
              : {}),
            summary: weatherLabel(current.weather_code),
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
