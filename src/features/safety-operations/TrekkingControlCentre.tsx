import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { emptyOperations, loadOperations } from "./operations";
import type {
  FeedResult,
  OperationsContext,
  OperationsProviders,
  OperationsSnapshot,
  RangerWarning,
  TrailClosure,
  WeatherReport,
} from "./operations";
import type { SatelliteResult } from "./satellite";

export interface TrekStatus {
  destination?: string;
  progressPercent?: number;
  eta?: string;
  connectivity?: string;
  batteryPercent?: number;
  lastFixAt?: string;
}

export interface TrekkingControlCentreProps {
  providers: OperationsProviders;
  context?: OperationsContext;
  trek?: TrekStatus;
  satellite?: SatelliteResult;
  refreshIntervalMs?: number;
}

function provenance<T>({
  availability,
  record,
  ageMinutes,
  reason,
}: FeedResult<T>): string {
  if (!record) return `Unavailable · ${reason || "No verified information."}`;
  return (
    `${availability === "stale" ? "Stale" : "Available"} · ${record.source} · ` +
    `observed ${record.observedAt} · age ${ageMinutes ?? "?"} min`
  );
}

function FeedCard<T>({
  title,
  feed,
  children,
}: {
  title: string;
  feed: FeedResult<T>;
  children: React.ReactNode;
}) {
  return (
    <View
      style={styles.card}
      accessibilityLabel={`${title}: ${provenance(feed)}`}
    >
      <Text style={styles.heading}>{title}</Text>
      <Text
        style={[
          styles.meta,
          feed.availability !== "available" && styles.warning,
        ]}
      >
        {provenance(feed)}
      </Text>
      {feed.availability === "available" ? (
        children
      ) : (
        <Text style={styles.body}>
          {feed.availability === "stale"
            ? "Current safety status cannot be confirmed from this older report."
            : "Safety information is unavailable."}
        </Text>
      )}
    </View>
  );
}

function Weather({ feed }: { feed: FeedResult<WeatherReport> }) {
  return (
    <FeedCard title="Weather" feed={feed}>
      <Text style={styles.body}>{feed.record?.value.summary}</Text>
      {feed.record?.value.temperatureC !== undefined && (
        <Text style={styles.body}>
          Temperature: {feed.record.value.temperatureC}°C
        </Text>
      )}
      {feed.record?.value.windKph !== undefined && (
        <Text style={styles.body}>Wind: {feed.record.value.windKph} km/h</Text>
      )}
      {feed.record?.value.warnings?.map((warning, index) => (
        <Text key={index} style={styles.warning}>
          Warning: {warning}
        </Text>
      ))}
    </FeedCard>
  );
}

function Closures({ feed }: { feed: FeedResult<TrailClosure[]> }) {
  return (
    <FeedCard title="Trail closures" feed={feed}>
      {feed.record?.value.length ? (
        feed.record.value.map((item) => (
          <Text key={item.id} style={styles.body}>
            {item.trailName}: {item.status} · {item.description}
          </Text>
        ))
      ) : (
        <Text style={styles.body}>
          No closures reported by this source at the observed time.
        </Text>
      )}
    </FeedCard>
  );
}

function Warnings({ feed }: { feed: FeedResult<RangerWarning[]> }) {
  return (
    <FeedCard title="Ranger warnings" feed={feed}>
      {feed.record?.value.length ? (
        feed.record.value.map((item) => (
          <Text key={item.id} style={styles.body}>
            {item.severity.toUpperCase()}: {item.title} · {item.description}
          </Text>
        ))
      ) : (
        <Text style={styles.body}>
          No warnings reported by this source at the observed time.
        </Text>
      )}
    </FeedCard>
  );
}

function percent(value: number | undefined): string {
  return value !== undefined &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
    ? `${Math.round(value)}%`
    : "Unavailable";
}

function TrekCard({ trek }: { trek?: TrekStatus }) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Trip status</Text>
      {!trek ? (
        <Text style={styles.body}>Trip telemetry unavailable.</Text>
      ) : (
        <>
          <Text style={styles.body}>
            Destination: {trek.destination || "Unavailable"}
          </Text>
          <Text style={styles.body}>
            Progress: {percent(trek.progressPercent)}
          </Text>
          <Text style={styles.body}>ETA: {trek.eta || "Unavailable"}</Text>
          <Text style={styles.body}>
            Connectivity: {trek.connectivity || "Unavailable"}
          </Text>
          <Text style={styles.body}>
            Battery: {percent(trek.batteryPercent)}
          </Text>
          <Text style={styles.meta}>
            Last position: {trek.lastFixAt || "Unavailable"}
          </Text>
        </>
      )}
    </View>
  );
}

function SatelliteCard({ result }: { result?: SatelliteResult }) {
  const status = !result
    ? "Unavailable · No satellite status supplied."
    : result.delivery === "unavailable" || result.delivery === "failed"
      ? `${result.delivery === "failed" ? "Failed" : "Unavailable"} · ${result.reason}`
      : `${result.delivery === "confirmed" ? "Provider confirmed delivery" : "Pending provider confirmation"} · ` +
        `${result.receipt.provider} · ${result.receipt.updatedAt}`;
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Satellite message</Text>
      <Text
        style={[
          styles.body,
          result?.delivery !== "confirmed" && styles.warning,
        ]}
      >
        {status}
      </Text>
      <Text style={styles.meta}>
        Satellite delivery requires a supported provider and its receipt.
      </Text>
    </View>
  );
}

export function TrekkingControlCentre({
  providers,
  context = {},
  trek,
  satellite,
  refreshIntervalMs = 60_000,
}: TrekkingControlCentreProps) {
  const [loaded, setLoaded] = useState<{
    key: string;
    providers: OperationsProviders;
    value: OperationsSnapshot;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const { latitude, longitude, trailId } = context;
  const key = JSON.stringify([latitude, longitude, trailId, revision]);
  const loading = loaded?.key !== key || loaded.providers !== providers;
  const snapshot = loading ? emptyOperations() : loaded.value;

  useEffect(() => {
    let active = true;
    loadOperations(providers, { latitude, longitude, trailId }).then(
      (value) => {
        if (active) setLoaded({ key, providers, value });
      },
    );
    return () => {
      active = false;
    };
  }, [providers, latitude, longitude, trailId, key]);

  useEffect(() => {
    if (!refreshIntervalMs || refreshIntervalMs < 60_000) return;
    const timer = setInterval(refresh, refreshIntervalMs);
    return () => clearInterval(timer);
  }, [refresh, refreshIntervalMs]);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Trekking Control Centre</Text>
      <Text style={styles.intro}>
        Safety reports are shown only when a configured provider supplies a
        dated source.
      </Text>
      <Pressable
        onPress={refresh}
        accessibilityRole="button"
        accessibilityLabel="Refresh safety reports"
        style={styles.button}
      >
        <Text style={styles.buttonText}>Refresh reports</Text>
      </Pressable>
      {loading && (
        <ActivityIndicator accessibilityLabel="Loading safety reports" />
      )}
      <TrekCard trek={trek} />
      <SatelliteCard result={satellite} />
      <Weather feed={snapshot.weather} />
      <Closures feed={snapshot.trailClosures} />
      <Warnings feed={snapshot.rangerWarnings} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f5f7f5" },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  title: { fontSize: 24, fontWeight: "700", color: "#173324" },
  intro: { fontSize: 14, color: "#42564a" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: "#dce5dc",
  },
  heading: { fontSize: 18, fontWeight: "700", color: "#173324" },
  meta: { fontSize: 12, color: "#486253" },
  body: { fontSize: 14, color: "#26382d" },
  warning: { color: "#9c3f18" },
  button: {
    alignSelf: "flex-start",
    backgroundColor: "#165b39",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  buttonText: { color: "#fff", fontWeight: "700" },
});
