import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";
const disk = new Map();
let background = false,
  watcher;
const storage = {
  getItem: async (key) => disk.get(key) ?? null,
  setItem: async (key, value) => disk.set(key, value),
  multiRemove: async (keys) => keys.forEach((key) => disk.delete(key)),
};
const location = {
  requestForegroundPermissionsAsync: async () => ({ granted: true }),
  requestBackgroundPermissionsAsync: async () => ({ granted: true }),
  hasStartedLocationUpdatesAsync: async () => background,
  startLocationUpdatesAsync: async () => {
    background = true;
  },
  stopLocationUpdatesAsync: async () => {
    background = false;
  },
  watchPositionAsync: async (_, callback) => {
    watcher = callback;
    return {
      remove() {
        watcher = undefined;
      },
    };
  },
  Accuracy: { High: 6 },
  ActivityType: { Fitness: 3 },
};
let registeredTask;
const service = loadCore("src/services/recording.ts", {
  "@react-native-async-storage/async-storage": storage,
  "expo-location": location,
  "expo-task-manager": {
    isTaskDefined: () => false,
    defineTask: (_, callback) => {
      registeredTask = callback;
    },
  },
  "./safety/tripSafetyMonitor": {
    tripSafetyMonitor: { processLocation: async () => {} },
  },
});
const fix = (timestamp, accuracy = 5) => ({
  timestamp,
  coords: {
    latitude: 12,
    longitude: 77 + timestamp / 1e9,
    altitude: 100,
    accuracy,
  },
});
test("background hike recording persists valid ordered fixes, pauses, resumes, recovers and discards", async () => {
  const start = await service.beginRecording();
  assert.equal(start.background, true);
  assert.equal(start.track.phase, "recording");
  await registeredTask({
    data: { locations: [fix(2000), fix(1000), fix(3000, 100)] },
  });
  let state = await service.readRecording();
  assert.equal(state.points.length, 2);
  assert.equal(state.points[0].timestamp, 1000);
  await service.pauseRecording();
  assert.equal(background, false);
  await service.processRecordingLocations([fix(4000)]);
  assert.equal((await service.readRecording()).points.length, 2);
  await service.beginRecording();
  await service.processRecordingLocations([fix(5000)]);
  state = await service.readRecording();
  assert.equal(state.points.length, 3);
  assert.deepEqual(state.segmentStarts, [0, 2]);
  assert.equal((await service.recoverRecording()).phase, "recording");
  background = false;
  assert.equal((await service.recoverRecording()).phase, "paused");
  await service.discardRecording();
  assert.equal((await service.readRecording()).phase, "idle");
  assert.equal(disk.size, 0);
});
test("foreground-only permission uses a watcher and pauses without adding fixes afterward", async () => {
  location.requestBackgroundPermissionsAsync = async () => ({ granted: false });
  const start = await service.beginRecording();
  assert.equal(start.background, false);
  assert.ok(watcher);
  watcher(fix(1000));
  await service.readRecording();
  assert.equal((await service.readRecording()).points.length, 1);
  await service.pauseRecording();
  assert.equal(watcher, undefined);
  await service.discardRecording();
});
