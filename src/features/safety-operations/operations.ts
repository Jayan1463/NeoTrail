export type FeedKind = "weather" | "trailClosures" | "rangerWarnings";
export type Availability = "available" | "stale" | "unavailable";

export interface SourceRecord<T> {
  value: T;
  source: string;
  observedAt: string;
  retrievedAt: string;
  expiresAt?: string;
  sourceUrl?: string;
}

export interface FeedResult<T> {
  availability: Availability;
  record?: SourceRecord<T>;
  reason?: string;
  ageMinutes?: number;
}

export interface WeatherReport {
  summary: string;
  temperatureC?: number;
  windKph?: number;
  precipitation?: { probability: number; mm: number; endsAt: number };
  warnings?: string[];
}

export interface TrailClosure {
  id: string;
  trailName: string;
  description: string;
  status: "closed" | "restricted";
}

export interface RangerWarning {
  id: string;
  title: string;
  description: string;
  severity: "info" | "caution" | "danger";
}

export interface OperationsContext {
  latitude?: number;
  longitude?: number;
  trailId?: string;
}

export interface OperationsProvider<T> {
  id: string;
  load(context: OperationsContext): Promise<SourceRecord<T> | null>;
}

export interface OperationsProviders {
  weather?: OperationsProvider<WeatherReport>;
  trailClosures?: OperationsProvider<TrailClosure[]>;
  rangerWarnings?: OperationsProvider<RangerWarning[]>;
}

export type OperationsSnapshot = {
  weather: FeedResult<WeatherReport>;
  trailClosures: FeedResult<TrailClosure[]>;
  rangerWarnings: FeedResult<RangerWarning[]>;
};

export const FEED_MAX_AGE_MS: Record<FeedKind, number> = {
  weather: 60 * 60_000,
  trailClosures: 24 * 60 * 60_000,
  rangerWarnings: 24 * 60 * 60_000,
};

const unavailable = (reason: string): FeedResult<never> => ({
  availability: "unavailable",
  reason,
});

export function assessRecord<T>(
  record: SourceRecord<T> | null,
  maxAgeMs: number,
  now = Date.now(),
): FeedResult<T> {
  if (!record)
    return unavailable("No information was supplied by the provider.");
  const observed = Date.parse(record.observedAt);
  const retrieved = Date.parse(record.retrievedAt);
  const expires =
    record.expiresAt === undefined ? undefined : Date.parse(record.expiresAt);
  if (
    !record.source.trim() ||
    !Number.isFinite(observed) ||
    !Number.isFinite(retrieved) ||
    (expires !== undefined && !Number.isFinite(expires)) ||
    observed > retrieved ||
    retrieved > now + 60_000 ||
    observed > now + 60_000 ||
    maxAgeMs <= 0 ||
    !Number.isFinite(maxAgeMs)
  ) {
    return unavailable(
      "Provider information has missing or invalid provenance.",
    );
  }
  const ageMinutes = Math.max(0, Math.floor((now - observed) / 60_000));
  const stale =
    now - observed > maxAgeMs || (expires !== undefined && now >= expires);
  return {
    availability: stale ? "stale" : "available",
    record,
    ageMinutes,
    ...(stale
      ? { reason: "Information is older than its allowed freshness window." }
      : {}),
  };
}

async function readFeed<T>(
  provider: OperationsProvider<T> | undefined,
  context: OperationsContext,
  maxAgeMs: number,
  now: number,
  validate: (value: T) => boolean,
): Promise<FeedResult<T>> {
  if (!provider) return unavailable("No provider configured.");
  try {
    const record = await provider.load(context);
    if (record && !validate(record.value))
      return unavailable("Provider returned invalid safety information.");
    return assessRecord(record, maxAgeMs, now);
  } catch {
    return unavailable("Provider could not be reached.");
  }
}

const nonempty = (value: unknown): value is string =>
  typeof value === "string" && Boolean(value.trim());
const validWeather = (value: WeatherReport) =>
  Boolean(
    value &&
    nonempty(value.summary) &&
    (value.temperatureC === undefined || Number.isFinite(value.temperatureC)) &&
    (value.windKph === undefined || Number.isFinite(value.windKph)) &&
    (value.warnings === undefined ||
      (Array.isArray(value.warnings) && value.warnings.every(nonempty))),
  );
const validClosures = (value: TrailClosure[]) =>
  Array.isArray(value) &&
  value.every(
    (item) =>
      item &&
      nonempty(item.id) &&
      nonempty(item.trailName) &&
      nonempty(item.description) &&
      ["closed", "restricted"].includes(item.status),
  );
const validWarnings = (value: RangerWarning[]) =>
  Array.isArray(value) &&
  value.every(
    (item) =>
      item &&
      nonempty(item.id) &&
      nonempty(item.title) &&
      nonempty(item.description) &&
      ["info", "caution", "danger"].includes(item.severity),
  );

export async function loadOperations(
  providers: OperationsProviders,
  context: OperationsContext = {},
  now = Date.now(),
): Promise<OperationsSnapshot> {
  const [weather, trailClosures, rangerWarnings] = await Promise.all([
    readFeed(
      providers.weather,
      context,
      FEED_MAX_AGE_MS.weather,
      now,
      validWeather,
    ),
    readFeed(
      providers.trailClosures,
      context,
      FEED_MAX_AGE_MS.trailClosures,
      now,
      validClosures,
    ),
    readFeed(
      providers.rangerWarnings,
      context,
      FEED_MAX_AGE_MS.rangerWarnings,
      now,
      validWarnings,
    ),
  ]);
  return { weather, trailClosures, rangerWarnings };
}

export function emptyOperations(): OperationsSnapshot {
  return {
    weather: unavailable("Not loaded."),
    trailClosures: unavailable("Not loaded."),
    rangerWarnings: unavailable("Not loaded."),
  };
}
