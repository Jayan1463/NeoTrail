import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Hike } from "../model/hike";

// A recoverable navigation session, separate from the saved route library.
const KEY = "neotrail.active-path.v1";
export async function setActivePath(path: Hike) {
  await AsyncStorage.setItem(KEY, JSON.stringify(path));
}
export async function readActivePath(): Promise<Hike | undefined> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : undefined;
}
export async function clearActivePath() {
  await AsyncStorage.removeItem(KEY);
}
