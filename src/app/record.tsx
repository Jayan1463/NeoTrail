import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import Animated from "react-native-reanimated";
import { useDraggablePanel } from "../components/useDraggablePanel";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TrailMap, MapHandle } from "../components/TrailMap";
import { Button, Press, RoundButton, T } from "../components/UI";
import { useTrail } from "../state/TrailStore";
import { emptyTrack, elapsedSeconds, trackStats, Hike } from "../model/hike";

import { readActivePath, clearActivePath } from "../services/activePath";
import { navigationForHike, planRoute } from "../services/planning";
import {
  initializeNavigationSession,
  processLocationUpdate,
} from "../services/navigation/navigationEngine";
import { tripSafetyMonitor } from "../services/safety/tripSafetyMonitor";
import type { NavigationSessionState, RealRouteResult } from "../types/trail";

import {
  beginRecording,
  pauseRecording,
  readRecording,
  recoverRecording,
  hasBackgroundRecording,
  discardRecording,
} from "../services/recording";
export default function Record() {
  const { palette: p, save, data } = useTrail(),
    insets = useSafeAreaInsets(),
    params = useLocalSearchParams<{
      route?: string;
      kind?: string;
      session?: string;
    }>();
  const { height: screenHeight } = useWindowDimensions();
  const [contentHeight, setContentHeight] = useState(500);
  const [compactHeight, setCompactHeight] = useState(221);
  const [sessionPath, setSessionPath] = useState<Hike>();
  const planned =
    sessionPath ??
    (params.kind === "hikes" ? data.hikes : data.routes).find(
      (r) => r.id === params.route,
    );
  const savedNavigation = useMemo(
    () => (planned ? navigationForHike(planned) : undefined),
    [planned],
  );
  const [rerouted, setRerouted] = useState<RealRouteResult>();
  const activeRoute = rerouted ?? savedNavigation;
  const [navigation, setNavigation] = useState<NavigationSessionState>();
  useEffect(() => {
    void Promise.resolve().then(() =>
      setNavigation(
        activeRoute ? initializeNavigationSession(activeRoute) : undefined,
      ),
    );
  }, [activeRoute]);
  const navigationRoute = useRef(activeRoute);
  useEffect(() => {
    navigationRoute.current = activeRoute;
  }, [activeRoute]);
  const [track, setTrack] = useState(emptyTrack),
    [now, setNow] = useState(() => Date.now()),
    [collapsed, setCollapsed] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("Start to record your hike."),
    [located, setLocated] = useState(false);
  const autoMinimized = useRef(false);
  useEffect(() => {
    if (track.phase !== "recording" || autoMinimized.current) return;
    const timer = setTimeout(() => {
      autoMinimized.current = true;
      setCollapsed(true);
    }, 650);
    return () => clearTimeout(timer);
  }, [track.phase]);
  const panelHeight = Math.min(contentHeight, screenHeight * 0.72);
  const panel = useDraggablePanel({
    height: panelHeight,
    minHeight: compactHeight,
    maxHeight: screenHeight * 0.72,
    collapsed,
    onCollapseChange: setCollapsed,
  });
  const map = useRef<MapHandle>(null),
    centered = useRef(false),
    lastCenteredPoint = useRef<number | undefined>(undefined),
    background = useRef(false);
  useEffect(() => {
    let mounted = true;
    void Promise.all([recoverRecording(), readActivePath()])
      .then(([value, path]) => {
        if (mounted) {
          if (
            !params.route &&
            path &&
            (path.id === params.session || value.phase !== "idle")
          )
            setSessionPath(path);
          setLocated(value.phase === "recording");
          void hasBackgroundRecording().then((enabled) => {
            background.current = enabled;
          });
          setTrack(value);
          if (value.phase !== "idle")
            setMessage(
              value.phase === "recording"
                ? "Live GPS navigation is active."
                : "Your unfinished hike is ready. Resume or finish to save it.",
            );
        }
      })
      .catch((e) => setMessage(String(e)));
    const tick = setInterval(() => {
      setNow(Date.now());
      void readRecording()
        .then((value) => {
          if (!mounted) return;
          setTrack(value);
          const lastPoint = value.points.at(-1),
            route = navigationRoute.current;
          if (lastPoint && value.phase === "recording") {
            if (
              !centered.current ||
              (params.session &&
                lastPoint.timestamp !== lastCenteredPoint.current)
            ) {
              lastCenteredPoint.current = lastPoint.timestamp;
              centered.current = true;
              map.current?.center(lastPoint);
            }
            if (route)
              setNavigation((previous) =>
                processLocationUpdate(
                  previous ?? initializeNavigationSession(route),
                  lastPoint,
                  route,
                  undefined,
                  undefined,
                  lastPoint.accuracyMeters,
                ),
              );
          }
        })
        .catch((e) => {
          if (mounted) setMessage(String(e));
        });
    }, 1000);
    const listener = AppState.addEventListener("change", (value) => {
      if (value !== "active" && !background.current)
        void pauseRecording().catch(() => {});
    });
    return () => {
      mounted = false;
      clearInterval(tick);
      listener.remove();
    };
  }, [params.route, params.session]);
  function close() {
    if (track.phase === "idle") router.back();
    else
      Alert.alert(
        "Leave this recording?",
        "Save your hike or keep recording.",
        [
          { text: "Keep recording", style: "cancel" },
          {
            text: "Discard recording",
            style: "destructive",
            onPress: () => {
              void discardRecording()
                .then(() => clearActivePath())
                .then(() => tripSafetyMonitor.stop())
                .then(() => router.back())
                .catch((e) => setMessage(String(e)));
            },
          },
        ],
      );
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  });
  async function begin() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await beginRecording();
      setTrack(result.track);
      background.current = result.background;
      setLocated(true);
      setMessage(
        result.background
          ? "Recording continues with the screen locked."
          : "Background location is off. Keep NeoTrail open to record.",
      );
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function pause() {
    try {
      setTrack(await pauseRecording());
      setMessage("Paused. Distance and time are not being added.");
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function finish() {
    if (busy) return;
    setBusy(true);
    try {
      const completed = await pauseRecording();
      setTrack(completed);
      if (completed.points.length < 2) {
        Alert.alert(
          "Keep exploring",
          "At least two GPS points are needed to save a track.",
        );
        return;
      }
      const h: Hike = {
        id: `hike-${Date.now()}`,
        name: `Hike · ${new Date().toLocaleDateString()}`,
        date: new Date().toISOString(),
        points: completed.points,
        segmentStarts: completed.segmentStarts,
        durationSeconds: elapsedSeconds(completed, Date.now()),
        notes: "",
        rating: 0,
        tags: [],
      };
      await save(h, "hikes");
      await discardRecording();
      await clearActivePath();
      await tripSafetyMonitor.stop().catch(() => {});
      router.replace({
        pathname: "/hike/[id]",
        params: { id: h.id, kind: "hikes" },
      });
    } catch {
      Alert.alert(
        "Could not save hike",
        "Your track is still open. Please try saving again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const stats = trackStats(track.points, track.segmentStarts),
    seconds = elapsedSeconds(track, now),
    time = `${Math.floor(seconds / 3600) ? `${Math.floor(seconds / 3600)}:` : ""}${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <TrailMap
        ref={map}
        points={track.points}
        segmentStarts={track.segmentStarts}
        plannedPoints={
          activeRoute
            ? activeRoute.routeCoordinates.map(([latitude, longitude]) => ({
                latitude,
                longitude,
              }))
            : planned?.points
        }
        plannedSegmentStarts={planned?.segmentStarts}
        bottomPadding={panelHeight + insets.bottom + 32}
        location={located}
        travelMode={activeRoute?.mode ?? "foot"}
        traveler={track.points.at(-1)}
      />
      <View
        style={{
          position: "absolute",
          top: insets.top + 8,
          left: 16,
          right: 16,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <RoundButton name="close" label="Close recording" onPress={close} />
        <RoundButton
          name="scan-outline"
          label="Fit planned path"
          onPress={() =>
            map.current?.fit(
              activeRoute
                ? activeRoute.routeCoordinates.map(([latitude, longitude]) => ({
                    latitude,
                    longitude,
                  }))
                : (planned?.points ?? track.points),
            )
          }
        />
        <RoundButton
          name="shield-checkmark-outline"
          label="Safety centre"
          onPress={() => router.push("/safety")}
        />
      </View>
      <Animated.View
        testID="journey-panel"
        {...panel.panHandlers}
        style={[
          {
            position: "absolute",
            bottom: insets.bottom + 12,
            left: 16,
            right: 16,
            overflow: "hidden",
            borderRadius: 26,
            backgroundColor: p.glass,
          },
          panel.animatedStyle,
        ]}
      >
        <ScrollView
          contentContainerStyle={{ gap: 8, padding: 12 }}
          onScroll={panel.onScroll}
          scrollEventThrottle={16}
          onContentSizeChange={(_, height) => {
            setContentHeight(height);
            if (collapsed) setCompactHeight(height);
          }}
          showsVerticalScrollIndicator={false}
        >
          <View {...panel.headerPanHandlers}>
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: p.border,
                alignSelf: "center",
              }}
            />
            <Press
              testID="journey-details-toggle"
              accessibilityRole="button"
              accessibilityLabel={
                collapsed ? "Show journey details" : "Minimize journey details"
              }
              accessibilityState={{ expanded: !collapsed }}
              onPress={() => setCollapsed((value) => !value)}
              style={{
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 4,
              }}
            >
              <T
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {time} · {(stats.distance / 1000).toFixed(2)} km
              </T>
              <T style={{ fontSize: 13, color: p.muted }}>
                {collapsed ? "Details ⌃" : "Minimize ⌄"}
              </T>
            </Press>
          </View>
          {activeRoute && navigation && (
            <View
              style={{
                backgroundColor: p.glass,
                borderRadius: 24,
                padding: 16,
                gap: 8,
              }}
            >
              <T style={{ fontWeight: "700" }}>
                {navigation.isOffRoute
                  ? "You are off the planned path"
                  : (activeRoute.steps[navigation.currentStepIndex]
                      ?.instruction ?? "Follow the path")}
              </T>
              <T style={{ color: p.muted, fontSize: 13 }}>
                {(navigation.remainingDistanceMeters / 1000).toFixed(2)} km
                remaining · ETA {navigation.estimatedArrivalTime} · next{" "}
                {Math.round(navigation.distanceToNextStepMeters)} m
              </T>
              {navigation.isOffRoute && (
                <Button
                  title="Calculate a new path"
                  disabled={busy || !track.points.length}
                  onPress={() => {
                    setBusy(true);
                    void planRoute(
                      {
                        source: track.points.at(-1)!,
                        destination: activeRoute.destinationPoint,
                        kind:
                          activeRoute.routeSource === "road"
                            ? "road"
                            : activeRoute.routeSource === "offTrail"
                              ? "offTrail"
                              : "trail",
                        profile: planned?.terrain?.profileType ?? "balanced",
                        mode:
                          activeRoute.mode === "foot"
                            ? "trekking"
                            : activeRoute.mode === "bike"
                              ? "mountainBike"
                              : activeRoute.mode === "driving"
                                ? "jeep"
                                : activeRoute.mode,
                        download: true,
                        forestPreference: planned?.tags.includes(
                          "forest-prefer",
                        )
                          ? "prefer"
                          : planned?.tags.includes("forest-avoid")
                            ? "avoid"
                            : "neutral",
                      },
                      setMessage,
                    )
                      .then((result) => {
                        setRerouted(result.choices[0].route);
                        setMessage("New path calculated.");
                      })
                      .catch((e) => setMessage(String(e)))
                      .finally(() => setBusy(false));
                  }}
                />
              )}
              {!collapsed && (
                <Button
                  secondary
                  title="Enable trip safety checks"
                  disabled={!track.points.length || busy}
                  onPress={() => {
                    setBusy(true);
                    void tripSafetyMonitor
                      .getSession()
                      .then((existing) =>
                        existing?.active
                          ? {
                              warnings: [
                                "Safety checks are already active. Open Safety centre to manage them.",
                              ],
                            }
                          : tripSafetyMonitor.start({
                              destination: activeRoute.destinationPoint,
                              destinationName: activeRoute.destinationName,
                              estimatedDurationMinutes:
                                navigation.remainingDurationMinutes,
                              initialLocation: track.points.at(-1)!,
                            }),
                      )
                      .then((result) =>
                        setMessage(
                          result.warnings.join(" ") ||
                            "Trip safety checks are active.",
                        ),
                      )
                      .catch((e) => setMessage(String(e)))
                      .finally(() => setBusy(false));
                  }}
                />
              )}
            </View>
          )}
          {!!planned && !activeRoute && (
            <T
              style={{
                backgroundColor: p.glass,
                padding: 12,
                borderRadius: 16,
              }}
            >
              This GPX has separate segments. The map preserves the gaps; turn
              guidance is unavailable across them.
            </T>
          )}
          {!collapsed && (
            <View
              style={{
                backgroundColor: p.glass,
                borderRadius: 30,
                padding: 16,
              }}
            >
              <Press
                accessibilityRole="button"
                accessibilityLabel={
                  collapsed ? "Expand stats" : "Collapse stats"
                }
                onPress={() => setCollapsed((v) => !v)}
                style={{ alignItems: "center", minHeight: 44 }}
              >
                <View
                  style={{
                    width: 36,
                    height: 5,
                    backgroundColor: p.raised,
                    borderRadius: 3,
                    marginBottom: 10,
                  }}
                />
                <T
                  style={{
                    fontSize: collapsed ? 28 : 60,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                    letterSpacing: -2,
                  }}
                >
                  {time}
                </T>
                {!collapsed && (
                  <T style={{ color: p.muted, fontSize: 13 }}>Duration</T>
                )}
              </Press>
              {!collapsed && (
                <View
                  style={{
                    flexDirection: "row",
                    borderTopWidth: 1,
                    borderColor: p.border,
                    marginTop: 14,
                    paddingTop: 14,
                  }}
                >
                  {[
                    {
                      value: `${(stats.distance / 1000).toFixed(2)}`,
                      unit: "km",
                      label: "Distance",
                    },
                    {
                      value: `${Math.round(stats.ascent)}`,
                      unit: "m",
                      label: "Gain",
                    },
                    {
                      value: track.points.at(-1)?.elevation?.toFixed(0) ?? "—",
                      unit: "m",
                      label: "Altitude",
                    },
                  ].map((item, i) => (
                    <View
                      key={item.label}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        borderLeftWidth: i ? 1 : 0,
                        borderColor: p.border,
                      }}
                    >
                      <T style={{ fontSize: 25, fontWeight: "600" }}>
                        {item.value}
                        <T style={{ fontSize: 13 }}> {item.unit}</T>
                      </T>
                      <T style={{ fontSize: 12, color: p.muted }}>
                        {item.label}
                      </T>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
          {(!collapsed ||
            ![
              "Live GPS navigation is active.",
              "Recording continues with the screen locked.",
              "Start to record your hike.",
            ].includes(message)) && (
            <T
              accessibilityLiveRegion="polite"
              style={{
                backgroundColor: p.glass,
                padding: 10,
                borderRadius: 14,
                textAlign: "center",
                color: p.muted,
                fontSize: 13,
              }}
            >
              {message}
            </T>
          )}
          <View
            style={{ flexDirection: "row", justifyContent: "center", gap: 14 }}
          >
            <View style={{ flex: 1 }}>
              <Button
                title={
                  busy
                    ? "Please wait…"
                    : track.phase === "recording"
                      ? "Pause"
                      : track.phase === "paused"
                        ? "Resume"
                        : "Start recording"
                }
                disabled={busy}
                onPress={() =>
                  track.phase === "recording" ? void pause() : void begin()
                }
              />
            </View>
            {track.phase !== "idle" && (
              <View style={{ flex: 1 }}>
                <Button
                  title="Finish hike"
                  secondary
                  disabled={busy}
                  onPress={() => void finish()}
                />
              </View>
            )}
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}
