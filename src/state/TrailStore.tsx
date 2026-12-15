import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useColorScheme } from "react-native";
import { Hike } from "../model/hike";
import { dark, light, Palette } from "../theme/design";

type Preferences = {
  name: string;
  appearance: "auto" | "light" | "dark";
  units: "km" | "mi";
};
type Library = { hikes: Hike[]; routes: Hike[]; preferences: Preferences };
const empty: Library = {
  hikes: [],
  routes: [],
  preferences: { name: "Explorer", appearance: "auto", units: "km" },
};
const key = "neotrail.library.v1";
const Context = createContext<{
  data: Library;
  ready: boolean;
  error: string | null;
  palette: Palette;
  isDark: boolean;
  save: (h: Hike, kind: "hikes" | "routes") => Promise<void>;
  remove: (id: string, kind: "hikes" | "routes") => Promise<void>;
  preferences: (p: Partial<Preferences>) => Promise<void>;
} | null>(null);
export function TrailProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Library>(empty),
    [ready, setReady] = useState(false),
    [error, setError] = useState<string | null>(null);
  const current = useRef(data),
    queue = useRef(Promise.resolve()),
    storageAvailable = useRef(false);
  const scheme = useColorScheme();
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!alive) return;
        if (!raw) {
          storageAvailable.current = true;
          return;
        }
        const value = JSON.parse(raw);
        if (!Array.isArray(value.hikes) || !Array.isArray(value.routes))
          throw new Error("Invalid saved library");
        const next = {
          ...empty,
          ...value,
          preferences: { ...empty.preferences, ...value.preferences },
        };
        current.current = next;
        setData(next);
        storageAvailable.current = true;
      })
      .catch(() => {
        if (alive)
          setError(
            "Your saved library could not be opened. It has not been overwritten.",
          );
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const update = useCallback((transform: (value: Library) => Library) => {
    const task = queue.current.then(async () => {
      if (!storageAvailable.current)
        throw new Error(
          "Your library has not loaded safely. Restart NeoTrail before saving changes.",
        );
      const next = transform(current.current);
      try {
        await AsyncStorage.setItem(key, JSON.stringify(next));
        current.current = next;
        setData(next);
        setError(null);
      } catch {
        setError("Your changes could not be saved. Please try again.");
        throw new Error("Unable to save to this device.");
      }
    });
    queue.current = task.catch(() => {});
    return task;
  }, []);
  const save = useCallback(
    (h: Hike, kind: "hikes" | "routes") =>
      update((v) => ({
        ...v,
        [kind]: [h, ...v[kind].filter((item) => item.id !== h.id)],
      })),
    [update],
  );
  const remove = useCallback(
    (id: string, kind: "hikes" | "routes") =>
      update((v) => ({ ...v, [kind]: v[kind].filter((h) => h.id !== id) })),
    [update],
  );
  const preferences = useCallback(
    (p: Partial<Preferences>) =>
      update((v) => ({ ...v, preferences: { ...v.preferences, ...p } })),
    [update],
  );
  const isDark =
    data.preferences.appearance === "dark" ||
    (data.preferences.appearance === "auto" && scheme === "dark");
  return (
    <Context.Provider
      value={{
        data,
        ready,
        error,
        isDark,
        palette: isDark ? dark : light,
        save,
        remove,
        preferences,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useTrail() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing TrailProvider");
  return value;
}
