import { closeScreen } from "../services/navigation/closeScreen";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import Animated from "react-native-reanimated";
import { floatingBar } from "../theme/design";
import { useDraggablePanel } from "../components/useDraggablePanel";
import { router, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TrailMap, MapHandle } from "../components/TrailMap";
import { Button, Press, RoundButton, T } from "../components/UI";
import { PlannerWeather } from "../components/PlannerWeather";
import { IndiaFinder } from "../components/IndiaFinder";
import { useTrail } from "../state/TrailStore";
import { Hike, TrackPoint } from "../model/hike";
import { beginRecording, recoverRecording } from "../services/recording";
import { setActivePath, clearActivePath } from "../services/activePath";
import { planRoute, PlannedChoice } from "../services/planning";
import { searchGlobalPlaces } from "../services/geocoding/geocodingService";
import type {
  GeocodingResult,
  RouteProfileType,
  TerrainTransportationMode,
} from "../types/trail";

export default function Planner() {
  const { palette: p, save } = useTrail(),
    insets = useSafeAreaInsets(),
    map = useRef<MapHandle>(null);
  const params = useLocalSearchParams<{
    lat?: string;
    lon?: string;
    destLat?: string;
    destLon?: string;
  }>();
  const [points, setPoints] = useState<TrackPoint[]>(() => {
    const candidates = [
      { latitude: Number(params.lat), longitude: Number(params.lon) },
      { latitude: Number(params.destLat), longitude: Number(params.destLon) },
    ];
    return candidates.filter(
      (point) =>
        Number.isFinite(point.latitude) &&
        Number.isFinite(point.longitude) &&
        Math.abs(point.latitude) <= 85 &&
        Math.abs(point.longitude) <= 180,
    );
  });
  const [kind, setKind] = useState<"offTrail" | "trail" | "road">("offTrail");
  const [forestPreference, setForestPreference] = useState<
    "neutral" | "prefer" | "avoid"
  >("neutral");
  const [terrainOverlay, setTerrainOverlay] = useState(true);
  const [mapType, setMapType] = useState<"standard" | "satellite" | "hybrid">(
    "standard",
  );
  const [dataSummary, setDataSummary] = useState("");
  const calculation = useRef<AbortController | null>(null);
  useEffect(() => () => calculation.current?.abort(), []);
  const [profile, setProfile] = useState<RouteProfileType>("balanced");
  const [mode, setMode] = useState<TerrainTransportationMode>("trekking");
  const [download, setDownload] = useState(true),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(
      "Choose your start and destination on the map.",
    );
  const [choices, setChoices] = useState<PlannedChoice[]>([]),
    [selected, setSelected] = useState(0),
    [query, setQuery] = useState(""),
    [places, setPlaces] = useState<GeocodingResult[]>([]);
  const choice = choices[selected];
  const { height: screenHeight } = useWindowDimensions();
  const [collapsed, setCollapsed] = useState(false);
  const [compactHeight, setCompactHeight] = useState(176);
  const [headerHeight, setHeaderHeight] = useState(52);
  const panelHeight = collapsed ? compactHeight : screenHeight * 0.58;
  const panel = useDraggablePanel({
    height: panelHeight,
    minHeight: compactHeight,
    maxHeight: screenHeight * 0.58,
    collapsed,
    onCollapseChange: setCollapsed,
  });
  useEffect(() => {
    if (points.length !== 2) return;
    const timer = setTimeout(() => {
      const path = choice?.route.routeCoordinates.map(
        ([latitude, longitude]) => ({ latitude, longitude }),
      );
      map.current?.fit(path ?? points);
    }, 380);
    return () => clearTimeout(timer);
  }, [points, choice, panelHeight]);
  function change() {
    setDataSummary("");
    setStatus("Ready to calculate with these options.");
    setChoices([]);
    setSelected(0);
  }
  function addPoint(point: TrackPoint) {
    if (busy) return;
    change();
    setPoints((v) => (v.length >= 2 ? [point] : [...v, point]));
  }
  async function calculate() {
    if (points.length !== 2 || busy) return;
    const controller = new AbortController();
    calculation.current = controller;
    setBusy(true);
    setStatus("Preparing route…");
    try {
      const result = await planRoute(
        {
          source: points[0],
          destination: points[1],
          kind,
          profile,
          mode,
          download,
          forestPreference: kind === "offTrail" ? forestPreference : "neutral",
          signal: controller.signal,
        },
        setStatus,
      );
      setChoices(result.choices);
      setSelected(0);
      setDataSummary(
        result.dataSummary ?? "Road routing · OpenStreetMap / FOSSGIS",
      );
      setStatus(
        result.checks
          ? `A* and Dijkstra checked · ${result.choices.length} terrain calculations · ${result.distinctPaths} distinct paths${result.checks.some((c) => !c.matched) ? ` · ${result.checks.filter((c) => !c.matched).length} unavailable objectives` : ""}`
          : "Road route calculated",
      );
      map.current?.fit(
        result.choices[0].route.routeCoordinates.map(
          ([latitude, longitude]) => ({ latitude, longitude }),
        ),
      );
    } catch (e) {
      const reason =
        e instanceof Error ? e.message : "Route calculation failed.";
      setStatus(reason);
      if (collapsed && !controller.signal.aborted)
        Alert.alert("Could not calculate path", reason);
    } finally {
      setBusy(false);
    }
  }
  async function finish(start: boolean) {
    if (!choice) return;
    setBusy(true);
    try {
      const id = `plan-${Date.now()}`;
      const path: Hike = {
        id,
        name: choice.terrain?.profileLabel ?? "Planned route",
        date: new Date().toISOString(),
        points:
          choice.points ??
          choice.route.routeCoordinates.map(([latitude, longitude]) => ({
            latitude,
            longitude,
          })),
        durationSeconds: choice.route.estimatedDurationMinutes * 60,
        notes: choice.route.warnings?.join("\n") ?? choice.route.summary,
        rating: 0,
        tags: [
          kind,
          ...(kind === "offTrail" ? [`forest-${forestPreference}`] : []),
          ...(kind === "road" ? [] : ["A*", "Dijkstra"]),
          choice.terrain?.profileType ?? profile,
          mode,
        ],
        navigation: choice.route,
        terrain: choice.terrain,
      };
      if (start) {
        const existing = await recoverRecording();
        if (existing.phase !== "idle") {
          Alert.alert(
            "Hike already in progress",
            "Finish or discard your current hike before starting another path.",
            [
              { text: "Stay here", style: "cancel" },
              {
                text: "Open current hike",
                onPress: () => router.push("/record"),
              },
            ],
          );
          return;
        }
        await setActivePath(path);
        try {
          await beginRecording();
        } catch (error) {
          await clearActivePath();
          throw error;
        }
        router.replace({ pathname: "/record", params: { session: id } });
      } else {
        await save(path, "routes");
        router.replace({
          pathname: "/hike/[id]",
          params: { id, kind: "routes" },
        });
      }
    } catch (e) {
      Alert.alert(
        start ? "Could not start navigation" : "Could not save route",
        String(e),
      );
    } finally {
      setBusy(false);
    }
  }
  function options<T extends string>(
    values: readonly T[],
    value: T,
    setter: (v: T) => void,
    invalidate = true,
  ) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {values.map((item) => (
          <Press
            key={item}
            testID={`planner-option-${item}`}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ selected: item === value }}
            onPress={() => {
              if (invalidate) change();
              setter(item);
            }}
            style={{
              backgroundColor: item === value ? p.accent : p.raised,
              borderRadius: 22,
              paddingHorizontal: 16,
              paddingVertical: 13,
            }}
          >
            <T
              style={{ color: item === value ? "#fff" : p.text, fontSize: 14 }}
            >
              {(
                {
                  offTrail: "Terrain corridor",
                  neutral: "Any land cover",
                  prefer: "Prefer forest",
                  avoid: "Avoid forest",
                  standard: "Map",
                  satellite: "Satellite",
                  hybrid: "Satellite + labels",
                  trail: "Trails",
                  road: "Roads",
                  trekking: "Hike",
                  mountainBike: "Mountain bike",
                  motorcycle: "Motorcycle",
                  jeep: "Jeep",
                  balanced: "Balanced",
                  shortest: "Shortest",
                  easiest: "Easiest",
                  fastest: "Fastest",
                  minimumAscent: "Least climb",
                  minimumSteepness: "Gentlest slopes",
                  custom: "Custom",
                } as Record<string, string>
              )[item] ?? item}
            </T>
          </Press>
        ))}
      </ScrollView>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <TrailMap
        ref={map}
        mapType={mapType}
        terrainOverlay={terrainOverlay}
        points={
          choice
            ? choice.route.routeCoordinates.map(([latitude, longitude]) => ({
                latitude,
                longitude,
              }))
            : []
        }
        waypoints={
          choice
            ? [
                {
                  latitude: choice.route.routeCoordinates[0][0],
                  longitude: choice.route.routeCoordinates[0][1],
                },
                {
                  latitude: choice.route.routeCoordinates.at(-1)![0],
                  longitude: choice.route.routeCoordinates.at(-1)![1],
                },
              ]
            : points
        }
        routeStyle="curved"
        bottomPadding={panelHeight + floatingBar.bottom(insets.bottom) + 16}
        onPoint={busy ? undefined : addPoint}
        location
      />
      <View
        style={{
          position: "absolute",
          top: insets.top + 8,
          left: 16,
          right: __DEV__ ? 76 : 16,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <RoundButton
          name="close"
          label="Close planner"
          onPress={() => {
            calculation.current?.abort();
            closeScreen("/map");
          }}
        />
        <RoundButton
          name="locate-outline"
          label="Use current location as start"
          onPress={() => {
            if (busy) return;
            setBusy(true);
            setStatus("Finding your current position…");
            void (async () => {
              try {
                const permission =
                  await Location.requestForegroundPermissionsAsync();
                if (!permission.granted)
                  throw new Error("Location permission is needed.");
                const position = await Location.getCurrentPositionAsync({});
                change();
                setPoints([position.coords]);
                map.current?.center(position.coords);
              } catch (e) {
                setStatus(String(e));
              } finally {
                setBusy(false);
              }
            })();
          }}
        />
        <RoundButton
          name="settings-outline"
          label="Terrain settings and imports"
          onPress={() => router.push("/terrain")}
        />
      </View>
      <Animated.View
        testID="planner-panel"
        {...panel.panHandlers}
        style={[
          {
            position: "absolute",
            left: floatingBar.inset,
            right: floatingBar.inset,
            bottom: floatingBar.bottom(insets.bottom),
            backgroundColor: p.glass,
            padding: 18,
            borderRadius: floatingBar.radius,
            overflow: "hidden",
          },
          panel.animatedStyle,
        ]}
      >
        <View
          {...panel.headerPanHandlers}
          onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
        >
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: p.border,
              alignSelf: "center",
              marginBottom: 4,
            }}
          />
          <Press
            testID="planner-details-toggle"
            accessibilityRole="button"
            accessibilityLabel={
              collapsed ? "Expand planner" : "Minimize planner"
            }
            accessibilityState={{ expanded: !collapsed }}
            onPress={() => setCollapsed((value) => !value)}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              minHeight: 44,
            }}
          >
            <T style={{ fontSize: 20, fontWeight: "700" }}>Plan your path</T>
            <T style={{ fontSize: 13, color: p.muted }}>
              {collapsed ? "Details ⌃" : "Minimize ⌄"}
            </T>
          </Press>
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={(_, height) => {
            if (collapsed) setCompactHeight(height + headerHeight + 36);
          }}
          onScroll={panel.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ gap: 12 }}
        >
          {collapsed ? (
            <>
              <T style={{ fontSize: 14, color: p.muted }}>
                {choice
                  ? `${choice.terrain?.profileLabel ?? "Selected path"} · ${choice.route.totalDistanceKm.toFixed(2)} km · ${choice.route.estimatedDurationMinutes} min`
                  : points.length === 0
                    ? "Tap your start on the map"
                    : points.length === 1
                      ? "Tap your destination on the map"
                      : "Start and destination ready"}
              </T>
              <Button
                title={
                  busy
                    ? "Working…"
                    : choice
                      ? "Start navigation"
                      : "Calculate path"
                }
                disabled={busy || points.length !== 2}
                onPress={() => (choice ? void finish(true) : void calculate())}
              />
            </>
          ) : (
            <>
              <T>
                {points.length === 0
                  ? "Tap your start"
                  : points.length === 1
                    ? "Tap your destination"
                    : "Start and destination set · tap to begin again"}
              </T>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  accessibilityLabel="Search for a place"
                  placeholder="Search places"
                  placeholderTextColor={p.muted}
                  value={query}
                  onChangeText={setQuery}
                  style={{
                    color: p.text,
                    backgroundColor: p.raised,
                    borderRadius: 16,
                    padding: 12,
                    flex: 1,
                  }}
                />
                <Button
                  title="Search"
                  disabled={busy || query.trim().length < 2}
                  onPress={() => {
                    void searchGlobalPlaces(query)
                      .then(setPlaces)
                      .catch((e) => setStatus(String(e)));
                  }}
                />
              </View>
              <IndiaFinder
                points={points}
                query={query}
                disabled={busy}
                onPick={(point) => {
                  change();
                  setPlaces([]);
                  setQuery("");
                  const next = points.length ? [points[0], point] : [point];
                  setPoints(next);
                  if (next.length === 1) map.current?.center(point);
                }}
              />
              {places.map((place) => (
                <Press
                  key={place.id}
                  onPress={() => {
                    addPoint(place);
                    map.current?.center(place);
                    setPlaces([]);
                  }}
                  style={{ padding: 12 }}
                >
                  <T>{place.name}</T>
                  <T style={{ color: p.muted, fontSize: 12 }}>
                    {place.description}
                  </T>
                </Press>
              ))}
              {!!points.length && (
                <PlannerWeather
                  key={points
                    .map((p) => p.latitude + "," + p.longitude)
                    .join("/")}
                  points={points}
                />
              )}
              {options(["offTrail", "trail", "road"] as const, kind, setKind)}
              {options(
                ["standard", "satellite", "hybrid"] as const,
                mapType,
                setMapType,
                false,
              )}
              <Press
                accessibilityRole="switch"
                accessibilityState={{ checked: terrainOverlay }}
                testID="planner-land-cover"
                onPress={() => setTerrainOverlay((v) => !v)}
                style={{ paddingVertical: 10 }}
              >
                <T>Forest / water layer: {terrainOverlay ? "On" : "Off"}</T>
                <T style={{ fontSize: 11, color: p.muted }}>
                  Green: forest · blue: water · N11E076 · ESA WorldCover 2021
                </T>
              </Press>
              {options(
                ["trekking", "mountainBike", "motorcycle", "jeep"] as const,
                mode,
                setMode,
              )}
              {kind !== "road" && (
                <T style={{ fontSize: 13, color: p.muted }}>
                  Route priority · all seven terrain objectives are calculated
                </T>
              )}
              {kind !== "road" &&
                options(
                  [
                    "balanced",
                    "shortest",
                    "easiest",
                    "fastest",
                    "minimumAscent",
                    "minimumSteepness",
                    "custom",
                  ] as const,
                  profile,
                  setProfile,
                )}
              {kind === "offTrail" &&
                options(
                  ["neutral", "prefer", "avoid"] as const,
                  forestPreference,
                  setForestPreference,
                )}
              {kind !== "road" && (
                <Press
                  accessibilityRole="switch"
                  accessibilityState={{ checked: download }}
                  disabled={busy}
                  onPress={() => {
                    change();
                    setDownload((v) => !v);
                  }}
                  style={{ paddingVertical: 10 }}
                >
                  <T>
                    Download missing terrain:{" "}
                    {download ? "On" : "Off · offline only"}
                  </T>
                </Press>
              )}
              <T
                accessibilityLiveRegion="polite"
                style={{ color: p.muted, fontSize: 13, lineHeight: 19 }}
              >
                {status}
              </T>
              <Button
                title={busy ? "Working…" : "Calculate path"}
                disabled={points.length !== 2 || busy}
                onPress={() => void calculate()}
              />
              {!!dataSummary && (
                <T style={{ fontSize: 12, color: p.muted, lineHeight: 18 }}>
                  {dataSummary}
                </T>
              )}
              {choices.map((item, i) => (
                <Press
                  key={item.terrain?.profileType ?? i}
                  testID={`route-choice-${item.terrain?.profileType ?? i}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selected === i }}
                  onPress={() => {
                    setSelected(i);
                    map.current?.fit(
                      item.route.routeCoordinates.map(
                        ([latitude, longitude]) => ({
                          latitude,
                          longitude,
                        }),
                      ),
                    );
                  }}
                  style={{
                    padding: 16,
                    borderRadius: 20,
                    backgroundColor: selected === i ? p.raised : p.surface,
                  }}
                >
                  <T style={{ fontWeight: "700" }}>
                    {item.terrain?.profileLabel ?? item.route.summary}{" "}
                    {selected === i ? "✓" : ""}
                  </T>
                  <T>
                    {item.route.totalDistanceKm.toFixed(2)} km ·{" "}
                    {item.route.estimatedDurationMinutes} min · +
                    {item.terrain?.elevationGainMeters ?? "—"} m
                  </T>
                  {item.terrain?.forestPercent !== undefined && (
                    <T style={{ fontSize: 12, color: p.muted }}>
                      {item.terrain.forestPercent}% forest cells · maximum grade{" "}
                      {item.terrain.maxSlopePercent}%
                    </T>
                  )}
                  {item.terrain?.algorithmCheck?.matched && (
                    <T style={{ fontSize: 12, color: p.muted }}>
                      A* + Dijkstra agree
                    </T>
                  )}
                  {!!item.terrain?.samePathAs && (
                    <T style={{ fontSize: 12, color: p.muted }}>
                      Shares the path with {item.terrain.samePathAs}
                    </T>
                  )}
                </Press>
              ))}
              {busy && (
                <Button
                  title="Cancel calculation"
                  secondary
                  onPress={() => {
                    calculation.current?.abort();
                    setStatus("Stopping calculation…");
                  }}
                />
              )}
              {choice?.route.warnings?.map((w) => (
                <T key={w} style={{ fontSize: 12, color: p.muted }}>
                  {w}
                </T>
              ))}
              {choice && (
                <>
                  <Button
                    title="Start navigation"
                    disabled={busy}
                    onPress={() => void finish(true)}
                  />
                  <Button
                    title="Save to routes"
                    secondary
                    disabled={busy}
                    onPress={() => void finish(false)}
                  />
                </>
              )}
            </>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
