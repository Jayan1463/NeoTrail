import { useState } from "react";
import {
  assessRecord,
  FEED_MAX_AGE_MS,
} from "../features/safety-operations/operations";
import type { TrackPoint } from "../model/hike";
import { operationsProviders } from "../services/operationsProviders";
import { Press, T } from "./UI";

async function conditions(point: TrackPoint) {
  try {
    const record = await operationsProviders.weather!.load(point);
    if (
      !record ||
      assessRecord(record, FEED_MAX_AGE_MS.weather).availability !== "available"
    )
      return "No recent data";
    const { summary, temperatureC, windKph } = record.value;
    return (
      summary +
      " · " +
      temperatureC +
      "°C · wind " +
      windKph +
      " km/h · " +
      new Date(record.observedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    );
  } catch {
    return "Unavailable";
  }
}

export function PlannerWeather({ points }: { points: TrackPoint[] }) {
  const [reports, setReports] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setReports([]);
    setReports(await Promise.all(points.map(conditions)));
    setBusy(false);
  }
  return (
    <>
      <Press
        testID="check-weather"
        accessibilityRole="button"
        disabled={busy}
        style={{ minHeight: 44, justifyContent: "center" }}
        onPress={() => void check()}
      >
        <T style={{ fontSize: 14, fontWeight: "600" }}>
          {busy
            ? "Checking…"
            : reports.length
              ? "Refresh weather"
              : "Check weather"}{" "}
          · Open-Meteo
        </T>
        <T style={{ fontSize: 12 }}>
          {points.length === 1 ? "Start only" : "Start and destination only"} ·
          online model, local time
        </T>
      </Press>
      {reports.map((report, i) => (
        <T key={i} style={{ fontSize: 14 }}>
          {i ? "Destination" : "Start"} · {report}
        </T>
      ))}
    </>
  );
}
