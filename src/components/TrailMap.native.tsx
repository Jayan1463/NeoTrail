import { Endpoint, endpointBelow } from "./Endpoint";
import {
  forwardRef,
  useImperativeHandle,
  useRef,
  useEffect,
  useState,
  useMemo,
} from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker, Overlay, Polyline } from "react-native-maps";
import * as Location from "expo-location";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { routeCurve } from "./routeCurve";
import { TrackPoint } from "../model/hike";
import { useTrail } from "../state/TrailStore";
import type { MapHandle, TrailMapProps } from "./trailMapTypes";
export type { MapHandle, TrailMapProps } from "./trailMapTypes";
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
  const map = useRef<MapView>(null),
    { palette: p, isDark } = useTrail();
  const [position, setPosition] = useState<TrackPoint>();

  useEffect(() => {
    if (!location || !travelMode) return;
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
  }, [location, travelMode, onFix]);
  const currentPosition = hidePosition ? undefined : position;
  const travelerIcon =
    travelMode === "driving" || travelMode === "jeep"
      ? "car"
      : travelMode === "motorcycle"
        ? "motorbike"
        : travelMode === "bike" || travelMode === "mountainBike"
          ? "bike"
          : "walk";
  useImperativeHandle(
    ref,
    () => ({
      center: (point) =>
        map.current?.animateToRegion(
          {
            ...point,
            latitudeDelta: travelMode ? 0.004 : 0.025,
            longitudeDelta: travelMode ? 0.004 : 0.025,
          },
          350,
        ),
      fit: (coordinates) => {
        // MapKit already reserves the planner panel through mapPadding.
        // Fit a pair around its midpoint so the panel isn't counted twice.
        if (coordinates.length === 2) {
          const [a, b] = coordinates;
          const width = Math.abs(a.longitude - b.longitude);
          if (width < 180) {
            map.current?.animateToRegion(
              {
                latitude: (a.latitude + b.latitude) / 2,
                longitude: (a.longitude + b.longitude) / 2,
                latitudeDelta: Math.max(
                  0.003,
                  Math.abs(a.latitude - b.latitude) *
                    (bottomPadding > 450 ? 6 : 2.6),
                ),
                longitudeDelta: Math.max(0.003, width * 1.6),
              },
              350,
            );
            return;
          }
        }
        if (coordinates.length > 1)
          map.current?.fitToCoordinates(coordinates, {
            edgePadding: {
              top: 142,
              right: 76,
              left: 76,
              bottom: 82,
            },
            animated: true,
          });
      },
    }),
    [travelMode, bottomPadding],
  );
  const framingPoints = points.length
    ? points
    : plannedPoints.length
      ? plannedPoints
      : waypoints;
  const renderedPaths = useMemo(() => {
    const boundaries = [...new Set([0, ...segmentStarts])].sort(
      (a, b) => a - b,
    );
    return boundaries.map((start, i) => {
      const segment = points.slice(start, boundaries[i + 1]);
      return routeStyle === "curved" ? routeCurve(segment) : segment;
    });
  }, [points, segmentStarts, routeStyle]);
  const renderedPlan = useMemo(() => {
    const boundaries = [...new Set([0, ...plannedSegmentStarts])].sort(
      (a, b) => a - b,
    );
    return boundaries.map((start, i) =>
      routeCurve(plannedPoints.slice(start, boundaries[i + 1])),
    );
  }, [plannedPoints, plannedSegmentStarts]);
  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      mapType={mapType}
      userInterfaceStyle={isDark ? "dark" : "light"}
      initialRegion={
        framingPoints.length
          ? { ...framingPoints[0], latitudeDelta: 0.06, longitudeDelta: 0.06 }
          : {
              latitude: 20.8,
              longitude: 78.9,
              latitudeDelta: 35,
              longitudeDelta: 28,
            }
      }
      onMapReady={() => {
        if (framingPoints.length > 1)
          map.current?.fitToCoordinates(framingPoints, {
            edgePadding: {
              top: 142,
              right: 76,
              left: 76,
              bottom: 82,
            },
            animated: false,
          });
      }}
      showsUserLocation={location && !travelMode}
      showsMyLocationButton={false}
      showsCompass={!travelMode && !onPoint}
      rotateEnabled
      pitchEnabled
      onPress={(e) => onPoint?.(e.nativeEvent.coordinate)}
      mapPadding={{ top: 60, left: 0, right: 0, bottom: bottomPadding }}
    >
      {location && travelMode && currentPosition && (
        <Marker
          coordinate={currentPosition}
          anchor={{ x: 0.5, y: 0.5 }}
          title="Your location"
          zIndex={100}
        >
          <View
            testID={`traveler-${travelerIcon}`}
            accessibilityLabel={`Your location · ${travelerIcon}`}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: "#1262d6",
              borderColor: "#fff",
              borderWidth: 3,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialCommunityIcons
              name={travelerIcon}
              size={27}
              color="#fff"
            />
          </View>
        </Marker>
      )}
      {terrainOverlay && (
        <Overlay
          bounds={[
            [11, 76],
            [12, 77],
          ]}
          image={require("../../assets/terrain/n11e076-landcover.png")}
          opacity={0.65}
        />
      )}
      {renderedPlan.map((coordinates, i) => (
        <Polyline
          key={`planned-${i}`}
          coordinates={coordinates}
          strokeColor={p.olive}
          strokeWidth={6}
          lineCap="round"
          lineJoin="round"
        />
      ))}
      {waypoints.map((coordinate, i) => (
        <Marker
          key={`waypoint-${i}`}
          coordinate={coordinate}
          title={i === 0 ? "Start" : "Destination"}
          centerOffset={{ x: 0, y: endpointBelow(waypoints, i) ? 27 : -27 }}
          zIndex={50}
        >
          <Endpoint start={i === 0} below={endpointBelow(waypoints, i)} />
        </Marker>
      ))}
      {renderedPaths.map((coordinates, i) => (
        <Polyline
          key={`track-${i}`}
          coordinates={coordinates}
          strokeColor={p.accent}
          strokeWidth={5}
          lineCap="round"
          lineJoin="round"
        />
      ))}
      {!waypoints.length && !!points.length && (
        <Marker coordinate={points[0]} title="Start" pinColor={p.olive} />
      )}
      {!travelMode && !waypoints.length && points.length > 1 && (
        <Marker
          coordinate={points[points.length - 1]}
          title="Finish"
          pinColor={p.accent}
        />
      )}
    </MapView>
  );
});
