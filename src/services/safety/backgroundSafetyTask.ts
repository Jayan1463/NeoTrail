import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import {
  SAFETY_LOCATION_TASK,
  processSafetyLocation,
} from "./tripSafetyMonitor";

if (!TaskManager.isTaskDefined(SAFETY_LOCATION_TASK)) {
  TaskManager.defineTask(SAFETY_LOCATION_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const locations =
      (data as { locations?: Location.LocationObject[] }).locations ?? [];
    for (const location of locations) {
      await processSafetyLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        timestamp: location.timestamp,
        accuracyMeters: location.coords.accuracy,
      });
    }
  });
}
