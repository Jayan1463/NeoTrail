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
    traveler,
    bottomPadding = 100,
  },
  ref,
) {
  const map = useRef<MapView>(null),
    { palette: p, isDark } = useTrail();
  const [position, setPosition] = useState<TrackPoint>();
  const hasTraveler = !!traveler;
  useEffect(() => {
    if (!location || !travelMode || hasTraveler) return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 3 },
      (fix) => {
        if (!cancelled) setPosition(fix.coords);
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
  }, [location, travelMode, hasTraveler]);
  const currentPosition = traveler ?? position;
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
          { ...point, latitudeDelta: 0.025, longitudeDelta: 0.025 },
          350,
        ),
      fit: (coordinates) => {
        if (coordinates.length > 1)
          map.current?.fitToCoordinates(coordinates, {
            edgePadding: {
              top: 140,
              right: 35,
              left: 35,
              bottom: bottomPadding,
            },
            animated: true,
          });
      },
    }),
    [bottomPadding],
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
              top: 140,
              right: 35,
              left: 35,
              bottom: bottomPadding,
            },
            animated: false,
          });
      }}
      showsUserLocation={location && !travelMode}
      showsMyLocationButton={false}
      showsCompass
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
              backgroundColor: p.olive,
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
          title={i === 0 ? "Selected start" : "Selected destination"}
          pinColor={i === 0 ? p.olive : p.accent}
          zIndex={50}
        />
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
      {!waypoints.length && points.length > 1 && (
        <Marker
          coordinate={points[points.length - 1]}
          title="Finish"
          pinColor={p.accent}
        />
      )}
    </MapView>
  );
});
