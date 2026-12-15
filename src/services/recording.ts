import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import {
  emptyTrack,
  Track,
  TrackAction,
  trackReducer,
  checkpointTrack,
  restoreTrack,
} from "../model/hike";
import { tripSafetyMonitor } from "./safety/tripSafetyMonitor";
export const RECORDING_TASK = "neotrail-active-hike-location";
const KEY = "neotrail.live-recording.v1",
  LEGACY = "neotrail.active-track.v1";
let writes: Promise<unknown> = Promise.resolve();
let watcher: Location.LocationSubscription | undefined;
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = writes.catch(() => {}).then(work);
  writes = next;
  return next;
}
async function read(): Promise<Track> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) {
    const previous = await AsyncStorage.getItem(LEGACY);
    return previous ? restoreTrack(JSON.parse(previous)) : emptyTrack();
  }
  const value = JSON.parse(raw) as Track;
  const checked = restoreTrack(value);
  if (
    !["idle", "paused", "recording"].includes(value.phase) ||
    !Number.isFinite(value.startedAt) ||
    value.startedAt < 0
  )
    throw new Error("Invalid active recording.");
  return { ...checked, phase: value.phase, startedAt: value.startedAt };
}
async function persist(track: Track) {
  await AsyncStorage.setItem(KEY, JSON.stringify(track));
  await AsyncStorage.setItem(
    LEGACY,
    JSON.stringify(checkpointTrack(track, Date.now())),
  );
  return track;
}
async function mutate(action: TrackAction) {
  return serialize(async () => persist(trackReducer(await read(), action)));
}
export async function processRecordingLocations(
  locations: Location.LocationObject[],
) {
  await serialize(async () => {
    let track = await read();
    if (track.phase !== "recording") return;
    for (const position of [...locations].sort(
      (a, b) => a.timestamp - b.timestamp,
    )) {
      if ((position.coords.accuracy ?? 100) > 50) continue;
      const point = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        elevation: position.coords.altitude ?? undefined,
        timestamp: position.timestamp,
        accuracyMeters: position.coords.accuracy ?? undefined,
      };
      track = trackReducer(track, { type: "point", point });
      await tripSafetyMonitor
        .processLocation({ ...point, accuracyMeters: position.coords.accuracy })
        .catch(() => {});
    }
    await persist(track);
  });
}
if (!TaskManager.isTaskDefined(RECORDING_TASK))
  TaskManager.defineTask(RECORDING_TASK, async ({ data, error }) => {
    if (error || !data) return;
    await processRecordingLocations(
      (data as { locations?: Location.LocationObject[] }).locations ?? [],
    );
  });
export async function hasBackgroundRecording() {
  return Location.hasStartedLocationUpdatesAsync(RECORDING_TASK).catch(
    () => false,
  );
}
export async function readRecording() {
  await writes.catch(() => {});
  return read();
}
export async function recoverRecording() {
  return serialize(async () => {
    const track = await read();
    const background = await Location.hasStartedLocationUpdatesAsync(
      RECORDING_TASK,
    ).catch(() => false);
    if (track.phase === "recording" && !background && !watcher)
      return persist(checkpointTrack(track, Date.now()));
    return track;
  });
}
export async function beginRecording(): Promise<{
  track: Track;
  background: boolean;
}> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted)
    throw new Error("Allow location in Settings to record your hike.");
  const backgroundPermission =
    await Location.requestBackgroundPermissionsAsync().catch(() => null);
  const track = await serialize(async () => {
    const current = await read();
    return persist(
      trackReducer(current, {
        type: current.phase === "paused" ? "resume" : "start",
        now: Date.now(),
      }),
    );
  });
  try {
    if (backgroundPermission?.granted) {
      if (!(await Location.hasStartedLocationUpdatesAsync(RECORDING_TASK)))
        await Location.startLocationUpdatesAsync(RECORDING_TASK, {
          accuracy: Location.Accuracy.High,
          distanceInterval: 3,
          timeInterval: 2000,
          activityType: Location.ActivityType.Fitness,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: "NeoTrail hike recording",
            notificationBody:
              "Recording your hike and following your planned path.",
            killServiceOnDestroy: false,
          },
        });
      watcher?.remove();
      watcher = undefined;
      return { track, background: true };
    }
    watcher?.remove();
    watcher = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: 3,
        timeInterval: 2000,
      },
      (position) => {
        void processRecordingLocations([position]).catch(() => {});
      },
    );
    return { track, background: false };
  } catch (error) {
    await pauseRecording();
    throw error;
  }
}
export async function pauseRecording() {
  const track = await mutate({ type: "pause", now: Date.now() });
  watcher?.remove();
  watcher = undefined;
  if (
    await Location.hasStartedLocationUpdatesAsync(RECORDING_TASK).catch(
      () => false,
    )
  )
    await Location.stopLocationUpdatesAsync(RECORDING_TASK);
  return track;
}
export async function discardRecording() {
  await pauseRecording();
  await serialize(async () => {
    await AsyncStorage.multiRemove([KEY, LEGACY]);
  });
}
