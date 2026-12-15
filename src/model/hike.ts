import type { RealRouteResult, TerrainRouteChoice } from "../types/trail";
import { XMLParser, XMLValidator } from "fast-xml-parser";

export type TrackPoint = {
  latitude: number;
  longitude: number;
  elevation?: number;
  timestamp?: number;
  accuracyMeters?: number;
};
export type Hike = {
  id: string;
  name: string;
  date: string;
  points: TrackPoint[];
  segmentStarts?: number[];
  durationSeconds: number;
  notes: string;
  rating: number;
  tags: string[];
  navigation?: RealRouteResult;
  terrain?: TerrainRouteChoice;
};
export type Track = {
  phase: "idle" | "recording" | "paused";
  startedAt: number;
  accumulatedMs: number;
  points: TrackPoint[];
  segmentStarts: number[];
};
export const emptyTrack = (): Track => ({
  phase: "idle",
  startedAt: 0,
  accumulatedMs: 0,
  points: [],
  segmentStarts: [0],
});
export function validPoint(p: TrackPoint) {
  return (
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  );
}
export function distanceMeters(a: TrackPoint, b: TrackPoint): number {
  if (!validPoint(a) || !validPoint(b)) return 0;
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad,
    dLon = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export function trackStats(
  points: TrackPoint[],
  segmentStarts: number[] = [0],
) {
  let distance = 0,
    ascent = 0,
    descent = 0;
  const starts = new Set(segmentStarts);
  for (let i = 1; i < points.length; i++) {
    if (starts.has(i)) continue;
    distance += distanceMeters(points[i - 1], points[i]);
    const a = points[i - 1].elevation,
      b = points[i].elevation;
    if (
      a !== undefined &&
      b !== undefined &&
      Number.isFinite(a) &&
      Number.isFinite(b)
    ) {
      const difference = b - a;
      if (difference > 0) ascent += difference;
      else descent -= difference;
    }
  }
  return { distance, ascent, descent };
}
export type TrackAction =
  | { type: "start" | "pause" | "resume"; now: number }
  | { type: "point"; point: TrackPoint }
  | { type: "reset" }
  | { type: "restore"; track: Track };
export function trackReducer(state: Track, action: TrackAction): Track {
  switch (action.type) {
    case "restore":
      return state.phase === "idle" ? action.track : state;
    case "start":
      return state.phase === "idle"
        ? { ...emptyTrack(), phase: "recording", startedAt: action.now }
        : state;
    case "pause":
      return state.phase === "recording"
        ? {
            ...state,
            phase: "paused",
            accumulatedMs:
              state.accumulatedMs + Math.max(0, action.now - state.startedAt),
          }
        : state;
    case "resume":
      return state.phase === "paused"
        ? {
            ...state,
            phase: "recording",
            startedAt: action.now,
            segmentStarts: [
              ...new Set([...state.segmentStarts, state.points.length]),
            ],
          }
        : state;
    case "point": {
      if (state.phase !== "recording" || !validPoint(action.point))
        return state;
      const last = state.points.at(-1);
      if (
        last?.timestamp !== undefined &&
        action.point.timestamp !== undefined &&
        action.point.timestamp <= last.timestamp
      )
        return state;
      return { ...state, points: [...state.points, action.point] };
    }
    case "reset":
      return emptyTrack();
  }
}
export function elapsedSeconds(state: Track, now: number) {
  return Math.floor(
    (state.accumulatedMs +
      (state.phase === "recording" ? Math.max(0, now - state.startedAt) : 0)) /
      1000,
  );
}
export function checkpointTrack(track: Track, now: number): Track {
  return {
    ...track,
    phase: track.phase === "idle" ? "idle" : "paused",
    startedAt: 0,
    accumulatedMs: elapsedSeconds(track, now) * 1000,
  };
}
export function restoreTrack(value: unknown): Track {
  if (!value || typeof value !== "object")
    throw new Error("Invalid track backup");
  const v = value as Track;
  if (
    !Array.isArray(v.points) ||
    !v.points.every((point) => point && validPoint(point)) ||
    !Number.isFinite(v.accumulatedMs) ||
    v.accumulatedMs < 0
  )
    throw new Error("Invalid track backup");
  if (
    !Array.isArray(v.segmentStarts) ||
    !v.segmentStarts.every(
      (i) => Number.isInteger(i) && i >= 0 && i <= v.points.length,
    )
  )
    throw new Error("Invalid segment backup");
  return {
    ...v,
    phase: "paused",
    startedAt: 0,
    segmentStarts: [...new Set([0, ...v.segmentStarts])].sort((a, b) => a - b),
  };
}
const list = (value: any): any[] =>
  value == null ? [] : Array.isArray(value) ? value : [value];
export function importGpx(xml: string, fallbackName = "Imported route"): Hike {
  if (xml.length > 20_000_000)
    throw new Error(
      "This GPX file is too large. Choose a file smaller than 20 MB.",
    );
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new Error(
      "GPX files containing document entities are not supported.",
    );
  if (XMLValidator.validate(xml) !== true)
    throw new Error("This file is not valid GPX XML.");
  const root = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    removeNSPrefix: true,
  }).parse(xml)?.gpx;
  if (!root || typeof root !== "object")
    throw new Error("Choose a GPX track or route file.");
  const tracks = list(root.trk),
    routes = list(root.rte);
  let segments = tracks
    .flatMap((t) => list(t.trkseg).map((s) => list(s.trkpt)))
    .filter((s) => s.length);
  if (!segments.length)
    segments = routes.map((r) => list(r.rtept)).filter((s) => s.length);
  const segmentStarts: number[] = [];
  const raw: any[] = [];
  for (const segment of segments) {
    segmentStarts.push(raw.length);
    for (const point of segment) raw.push(point);
  }
  const points: TrackPoint[] = raw.map((p) => {
    const point: TrackPoint = {
      latitude: Number(p.lat),
      longitude: Number(p.lon),
    };
    if (p.lat == null || p.lon == null || !validPoint(point))
      throw new Error("The GPX file contains an invalid coordinate.");
    if (p.ele != null && Number.isFinite(Number(p.ele)))
      point.elevation = Number(p.ele);
    const timestamp = Date.parse(String(p.time));
    if (Number.isFinite(timestamp)) point.timestamp = timestamp;
    return point;
  });
  if (points.length < 2)
    throw new Error("A route needs at least two valid GPS points.");
  const first = points[0].timestamp,
    last = points.at(-1)?.timestamp;
  return {
    id: `gpx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(
      tracks[0]?.name ?? routes[0]?.name ?? root.metadata?.name ?? fallbackName,
    ),
    date: new Date(first ?? Date.now()).toISOString(),
    points,
    segmentStarts,
    durationSeconds:
      first !== undefined && last !== undefined
        ? Math.max(0, Math.round((last - first) / 1000))
        : 0,
    notes: "",
    rating: 0,
    tags: [],
  };
}
function escapeXml(s: string) {
  return s.replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
}
export function exportGpx(hike: Hike): string {
  const starts = new Set(hike.segmentStarts ?? [0]);
  const points = hike.points
    .map(
      (p, i) =>
        `${i > 0 && starts.has(i) ? "</trkseg><trkseg>" : ""}${validPoint(p) ? `<trkpt lat="${p.latitude}" lon="${p.longitude}">${p.elevation !== undefined && Number.isFinite(p.elevation) ? `<ele>${p.elevation}</ele>` : ""}${p.timestamp !== undefined && Number.isFinite(p.timestamp) ? `<time>${new Date(p.timestamp).toISOString()}</time>` : ""}</trkpt>` : ""}`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="NeoTrail" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${escapeXml(hike.name)}</name><trkseg>${points}</trkseg></trk></gpx>`;
}
