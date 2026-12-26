import { Endpoint, endpointBelow } from "./Endpoint";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Camera,
  GeoJSONSource,
  ImageSource,
  Layer,
  Map as NativeMap,
  Marker,
  TransformRequestManager,
  type CameraRef,
  type CameraStop,
  type InitialViewState,
  type StyleSpecification,
} from "@maplibre/maplibre-react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Location from "expo-location";
import lightMap from "../../assets/maps/openfreemap-liberty.json";
import darkMap from "../../assets/maps/openfreemap-dark.json";
import type { TrackPoint } from "../model/hike";
import { useTrail } from "../state/TrailStore";
import {
  mapBounds,
  mapLineData,
  validMapPoint,
} from "../services/maps/mapGeometry";
import type { MapHandle, TrailMapProps } from "./trailMapTypes";
export type { MapHandle, TrailMapProps } from "./trailMapTypes";

const imageryKey = process.env.EXPO_PUBLIC_MAPTILER_API_KEY?.trim();

export const TrailMap = forwardRef<MapHandle, TrailMapProps>(function TrailMap(
  {
    points = [],
    routeStyle = "solid",
    terrainOverlay = false,
    waypoints = [],
    plannedPoints = [],
    plannedSegmentStarts = [0],
    segmentStarts = [0],
    mapType = "standard",
    onPoint,
    location = false,
    travelMode,
    hidePosition,
    onFix,
    bottomPadding = 100,
  },
  ref,
) {
  const { palette: p, isDark } = useTrail();
  const camera = useRef<CameraRef>(null);
  const ready = useRef(false);
  const pending = useRef<CameraStop | null>(null);
  const initiallyFramed = useRef(false);
  const [clientReady, setClientReady] = useState(false);
  const [height, setHeight] = useState(0);
  const [position, setPosition] = useState<TrackPoint>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedPin, setSelectedPin] = useState<string | null>(null);

  const imagery = mapType === "satellite" || mapType === "hybrid";
  const missingImageryKey = imagery && !imageryKey;
  const padding = useMemo(
    () => ({
      top: 60,
      right: 0,
      left: 0,
      bottom: Math.max(
        0,
        height ? Math.min(bottomPadding, height - 140) : bottomPadding,
      ),
    }),
    [bottomPadding, height],
  );
  const framingPoints = points.length
    ? points
    : plannedPoints.length
      ? plannedPoints
      : waypoints;
  const initialViewState = useRef<InitialViewState>({
    center:
      framingPoints.length && validMapPoint(framingPoints[0])
        ? [framingPoints[0].longitude, framingPoints[0].latitude]
        : [78.9, 20.8],
    zoom: framingPoints.length ? 12 : 3.3,
  });
  const style = useMemo<string | StyleSpecification>(() => {
    if (imagery && imageryKey) {
      return `https://api.maptiler.com/maps/${mapType}/style.json?key=${encodeURIComponent(imageryKey)}`;
    }
    return (isDark ? darkMap : lightMap) as unknown as StyleSpecification;
  }, [imagery, mapType, isDark]);

  useEffect(() => {
    // Identify the app to the public tile host before the native map starts requests.
    TransformRequestManager.addHeader({
      id: "neotrail-map-client",
      match: "^https://tiles\\.openfreemap\\.org/",
      name: "User-Agent",
      value: "NeoTrail/1.0.0 (Android hiking app)",
    });
    setClientReady(true);
  }, []);
  useEffect(() => {
    setLoadError(false);
    ready.current = false;
  }, [style, attempt]);
  useEffect(() => {
    if (!location) return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: onFix ? 0 : 3,
        timeInterval: 1500,
      },
      (fix) => {
        if (!cancelled && (!onFix || (fix.coords.accuracy ?? Infinity) <= 50)) {
          setPosition(fix.coords);
          onFix?.({
            ...fix.coords,
            timestamp: fix.timestamp,
            accuracyMeters: fix.coords.accuracy ?? undefined,
          });
        }
      },
    )
      .then((value) => {
        if (cancelled) value.remove();
        else subscription = value;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [location, onFix]);

  const apply = useCallback((stop: CameraStop) => {
    pending.current = stop;
    if (ready.current) {
      void camera.current?.setStop(stop).catch(() => setLoadError(true));
      pending.current = null;
    }
  }, []);
  const fit = useCallback(
    (coordinates: TrackPoint[], duration = 350) => {
      const bounds = mapBounds(coordinates);
      if (!bounds) return;
      apply({
        bounds,
        duration,
        easing: "ease",
        padding: {
          top: 140,
          right: 74,
          left: 74,
          bottom: Math.max(
            0,
            height ? Math.min(bottomPadding + 65, height - 220) : bottomPadding,
          ),
        },
      });
    },
    [apply, bottomPadding, height],
  );
  useImperativeHandle(
    ref,
    () => ({
      center: (point) => {
        if (validMapPoint(point))
          apply({
            center: [point.longitude, point.latitude],
            zoom: 14,
            duration: 350,
            easing: "ease",
            padding,
          });
      },
      fit: (coordinates) => fit(coordinates),
    }),
    [apply, fit, padding],
  );

  const paths = useMemo(
    () => mapLineData(points, segmentStarts, routeStyle === "curved"),
    [points, segmentStarts, routeStyle],
  );
  const plan = useMemo(
    () => mapLineData(plannedPoints, plannedSegmentStarts, true),
    [plannedPoints, plannedSegmentStarts],
  );
  const currentPosition = hidePosition ? undefined : position;
  const travelerIcon =
    travelMode === "driving" || travelMode === "jeep"
      ? "car"
      : travelMode === "motorcycle"
        ? "motorbike"
        : travelMode === "bike" || travelMode === "mountainBike"
          ? "bike"
          : "walk";

  function pin(point: TrackPoint, id: string, title: string, color: string) {
    if (!validMapPoint(point)) return null;
    if (id.startsWith("waypoint-")) {
      const start = id === "waypoint-0";
      const below = endpointBelow(waypoints, start ? 0 : 1);
      return (
        <Marker
          key={id}
          id={id}
          lngLat={[point.longitude, point.latitude]}
          anchor={below ? "top" : "bottom"}
          accessibilityLabel={title}
        >
          <Endpoint start={start} below={below} />
        </Marker>
      );
    }
    return (
      <Marker
        key={id}
        id={id}
        lngLat={[point.longitude, point.latitude]}
        anchor="bottom"
        accessibilityLabel={title}
        onPress={(event) => {
          event.stopPropagation();
          setSelectedPin((value) => (value === id ? null : id));
        }}
      >
        <View collapsable={false} style={{ alignItems: "center" }}>
          {selectedPin === id && (
            <Text
              style={{
                position: "absolute",
                bottom: 38,
                width: 94,
                padding: 8,
                borderRadius: 8,
                textAlign: "center",
                color: p.text,
                backgroundColor: p.background,
              }}
            >
              {title}
            </Text>
          )}
          <MaterialCommunityIcons name="map-marker" size={36} color={color} />
        </View>
      </Marker>
    );
  }

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {clientReady && (
        <NativeMap
          key={attempt}
          testID="trail-map"
          style={StyleSheet.absoluteFill}
          mapStyle={style}
          dragPan
          touchZoom
          touchRotate
          touchPitch
          compass
          attribution
          logo={false}
          compassPosition={{ top: 65, left: 12 }}
          attributionPosition={{ bottom: padding.bottom + 8, left: 8 }}
          onPress={(event) => {
            setSelectedPin(null);
            const [longitude, latitude] = event.nativeEvent.lngLat;
            onPoint?.({ latitude, longitude });
          }}
          onDidFailLoadingMap={() => {
            ready.current = false;
            setLoadError(true);
          }}
          onDidFinishLoadingStyle={() => {
            ready.current = true;
            setLoadError(false);
            if (pending.current) apply(pending.current);
            else if (!initiallyFramed.current && framingPoints.length > 1)
              fit(framingPoints, 0);
            initiallyFramed.current = true;
          }}
        >
          <Camera
            ref={camera}
            initialViewState={initialViewState.current}
            padding={padding}
            maxZoom={20}
          />
          {terrainOverlay && (
            <ImageSource
              id="regional-land-cover"
              url={require("../../assets/terrain/n11e076-landcover.png")}
              coordinates={[
                [76, 12],
                [77, 12],
                [77, 11],
                [76, 11],
              ]}
            >
              <Layer
                id="regional-land-cover-layer"
                type="raster"
                paint={{ "raster-opacity": 0.65, "raster-fade-duration": 0 }}
              />
            </ImageSource>
          )}
          {!!plan.geometry.coordinates.length && (
            <GeoJSONSource id="planned-route" data={plan}>
              <Layer
                id="planned-route-line"
                type="line"
                layout={{ "line-cap": "round", "line-join": "round" }}
                paint={{ "line-color": p.olive, "line-width": 6 }}
              />
            </GeoJSONSource>
          )}
          {!!paths.geometry.coordinates.length && (
            <GeoJSONSource id="recorded-track" data={paths}>
              <Layer
                id="recorded-track-line"
                type="line"
                layout={{ "line-cap": "round", "line-join": "round" }}
                paint={{ "line-color": p.accent, "line-width": 5 }}
              />
            </GeoJSONSource>
          )}
          {waypoints.map((point, i) =>
            pin(
              point,
              `waypoint-${i}`,
              i === 0 ? "Start" : "Destination",
              i === 0 ? p.olive : p.accent,
            ),
          )}
          {!waypoints.length &&
            !!points.length &&
            pin(points[0], "track-start", "Start", p.olive)}
          {!travelMode &&
            !waypoints.length &&
            points.length > 1 &&
            pin(points[points.length - 1], "track-end", "Finish", p.accent)}
          {location && currentPosition && validMapPoint(currentPosition) && (
            <Marker
              id="traveler"
              lngLat={[currentPosition.longitude, currentPosition.latitude]}
              accessibilityLabel="Your location"
            >
              <View
                collapsable={false}
                testID={`traveler-${travelMode ? travelerIcon : "location"}`}
                style={{
                  width: travelMode ? 44 : 22,
                  height: travelMode ? 44 : 22,
                  borderRadius: 22,
                  backgroundColor: "#1262d6",
                  borderColor: "#fff",
                  borderWidth: 3,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {travelMode && (
                  <MaterialCommunityIcons
                    name={travelerIcon}
                    size={27}
                    color="#fff"
                  />
                )}
              </View>
            </Marker>
          )}
        </NativeMap>
      )}
      {(loadError || missingImageryKey) && (
        <View
          style={{
            position: "absolute",
            top: 150,
            left: 20,
            right: 20,
            padding: 14,
            borderRadius: 14,
            backgroundColor: p.background,
            gap: 8,
          }}
        >
          <Text style={{ color: p.text }}>
            {missingImageryKey
              ? "Satellite imagery is not configured. The street map is shown instead."
              : "The map could not load. Check your internet connection and try again."}
          </Text>
          {!missingImageryKey && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                ready.current = false;
                setAttempt((value) => value + 1);
              }}
            >
              <Text style={{ color: p.olive, fontWeight: "700" }}>
                Retry map
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
});
