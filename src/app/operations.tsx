import { closeScreen } from "../services/navigation/closeScreen";
import { useEffect, useState } from "react";
import { View } from "react-native";
import * as Location from "expo-location";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Button, Page, RoundButton, T } from "../components/UI";
import { useTrail } from "../state/TrailStore";
import {
  emptyOperations,
  loadOperations,
  OperationsSnapshot,
} from "../features/safety-operations/operations";
import {
  operationsProviders,
  saveRegionalFeeds,
} from "../services/operationsProviders";
import { tripSafetyMonitor } from "../services/safety/tripSafetyMonitor";

export default function Operations() {
  const { palette: p } = useTrail();
  const [feeds, setFeeds] = useState<OperationsSnapshot>(() =>
      emptyOperations(),
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [trip, setTrip] = useState("No active trip");
  async function refresh() {
    await Promise.resolve();
    setBusy(true);
    try {
      const session = await tripSafetyMonitor.getSession();
      setTrip(
        session?.active
          ? `${session.destinationName} · ETA ${new Date(session.plannedArrivalAt).toLocaleTimeString()}`
          : "No active trip",
      );
      let point = session?.lastLocation;
      if (!point) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.granted) {
          const fix = await Location.getCurrentPositionAsync({});
          point = { ...fix.coords, timestamp: fix.timestamp };
        }
      }
      setFeeds(await loadOperations(operationsProviders, point ?? {}));
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Page
      title="Trekking control centre"
      actions={
        <RoundButton
          name="close"
          label="Close control centre"
          onPress={() => closeScreen("/map")}
        />
      }
    >
      <T style={{ fontSize: 21, fontWeight: "700", marginBottom: 18 }}>
        {trip}
      </T>
      {(["weather", "trailClosures", "rangerWarnings"] as const).map((key) => {
        const feed = feeds[key];
        return (
          <View
            key={key}
            style={{
              backgroundColor: p.surface,
              borderRadius: 24,
              padding: 20,
              marginBottom: 14,
              gap: 10,
            }}
          >
            <T style={{ fontSize: 21, fontWeight: "700" }}>
              {key.replace(/([A-Z])/g, " $1")}
            </T>
            <T style={{ color: p.accent }}>
              {feed.availability}{" "}
              {feed.ageMinutes !== undefined
                ? `· ${feed.ageMinutes} min old`
                : ""}
            </T>
            <T style={{ color: p.muted }}>
              {feed.record
                ? `${feed.record.source}\nObserved ${feed.record.observedAt}`
                : feed.reason}
            </T>
            {feed.availability === "available" && (
              <T style={{ lineHeight: 23 }}>
                {key === "weather"
                  ? `${feeds.weather.record?.value.summary}\n${feeds.weather.record?.value.temperatureC}°C · wind ${feeds.weather.record?.value.windKph} km/h`
                  : key === "trailClosures"
                    ? feeds.trailClosures.record?.value
                        .map(
                          (v) =>
                            `${v.trailName}: ${v.status} · ${v.description}`,
                        )
                        .join("\n") ||
                      "No closures reported by the imported source at this time."
                    : feeds.rangerWarnings.record?.value
                        .map(
                          (v) => `${v.severity}: ${v.title} · ${v.description}`,
                        )
                        .join("\n") ||
                      "No warnings reported by the imported source at this time."}
              </T>
            )}
          </View>
        );
      })}
      <View
        style={{
          backgroundColor: p.surface,
          padding: 20,
          borderRadius: 24,
          marginBottom: 20,
          gap: 10,
        }}
      >
        <T style={{ fontWeight: "700" }}>
          Satellite communication · unavailable
        </T>
        <T style={{ color: p.muted }}>
          No supported satellite provider is configured. Delivery cannot be
          confirmed.
        </T>
      </View>
      <View style={{ gap: 12 }}>
        <Button
          title={busy ? "Refreshing…" : "Refresh reports"}
          disabled={busy}
          onPress={() => void refresh()}
        />
        <Button
          title="Import sourced regional reports"
          secondary
          disabled={busy}
          onPress={() => {
            void (async () => {
              try {
                const result = await DocumentPicker.getDocumentAsync({
                  type: "application/json",
                });
                if (result.canceled) return;
                const file = new File(result.assets[0].uri);
                if (file.size > 1_000_000)
                  throw new Error("Report file is too large.");
                await saveRegionalFeeds(JSON.parse(await file.text()));
                await refresh();
              } catch (e) {
                setMessage(String(e));
              }
            })();
          }}
        />
      </View>
      {!!message && <T>{message}</T>}
      <T style={{ color: p.muted, fontSize: 12, marginTop: 20 }}>
        Weather: Open-Meteo. Regional imports require source, observedAt,
        retrievedAt and value fields. Older reports are labelled stale.
      </T>
    </Page>
  );
}
