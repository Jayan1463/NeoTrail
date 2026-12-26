import { useCallback, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Alert, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TrailMap, MapHandle } from "../../components/TrailMap";
import { Icon, Press, RoundButton, T } from "../../components/UI";
import { Sheet } from "../../components/Sheet";
import { useTrail } from "../../state/TrailStore";
import { floatingBar } from "../../theme/design";
import { readActivePath } from "../../services/activePath";
import type { TravelMode } from "../../types/trail";
import { trackStats } from "../../model/hike";
import * as Location from "expo-location";

export default function MapScreen() {
  const { data, palette: p } = useTrail(),
    insets = useSafeAreaInsets(),
    map = useRef<MapHandle>(null);
  const [layer, setLayer] = useState<"standard" | "satellite" | "hybrid">(
      "standard",
    ),
    [layers, setLayers] = useState(false),
    [permission, setPermission] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelMode>("foot");
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      setFocused(true);
      void readActivePath()
        .then((path) => {
          if (alive) setTravelMode(path?.navigation?.mode ?? "foot");
        })
        .catch(() => {});
      return () => {
        alive = false;
        setFocused(false);
      };
    }, []),
  );
  const totals = data.hikes
    .map((h) => trackStats(h.points, h.segmentStarts))
    .reduce(
      (v, h) => ({
        distance: v.distance + h.distance,
        ascent: v.ascent + h.ascent,
      }),
      { distance: 0, ascent: 0 },
    );
  async function locate() {
    try {
      const r = await Location.requestForegroundPermissionsAsync();
      if (!r.granted)
        return Alert.alert(
          "Location is off",
          "Enable location for NeoTrail in iPhone Settings to center the map.",
        );
      setPermission(true);
      const l = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      map.current?.center(l.coords);
    } catch {
      Alert.alert(
        "Location unavailable",
        "Move somewhere with a clearer view of the sky, then try again.",
      );
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <TrailMap
        ref={map}
        travelMode={travelMode}
        mapType={layer}
        location={permission && focused}
        bottomPadding={
          floatingBar.bottom(insets.bottom) +
          floatingBar.height * 2 +
          floatingBar.gap +
          16
        }
      />
      <View
        style={{
          position: "absolute",
          top: insets.top + (__DEV__ ? 62 : 8),
          left: 16,
          right: 16,
          flexDirection: "row",
          justifyContent: "flex-end",
        }}
      >
        <View style={{ gap: 10 }}>
          <RoundButton
            name="trail-sign-outline"
            label="Explore nearby trails"
            onPress={() => router.push("/explore")}
          />
          <RoundButton
            name="navigate-outline"
            label="Plan a path"
            onPress={() => router.push("/planner")}
          />
          <RoundButton
            name="layers-outline"
            label="Base map"
            onPress={() => setLayers(true)}
          />
          <RoundButton
            name="locate-outline"
            label="My location"
            onPress={() => void locate()}
          />
        </View>
      </View>
      <View
        testID="map-stats-strip"
        style={{
          position: "absolute",
          bottom:
            floatingBar.bottom(insets.bottom) +
            floatingBar.height +
            floatingBar.gap,
          left: floatingBar.inset,
          right: floatingBar.inset,
          height: floatingBar.height,
          backgroundColor: p.glass,
          paddingVertical: 8,
          borderRadius: floatingBar.radius,
          borderWidth: 1,
          borderColor: p.border,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        {[
          { label: "Hikes", value: String(data.hikes.length) },
          {
            label: "Distance",
            value: totals.distance
              ? `${(totals.distance / 1000).toFixed(1)} km`
              : "—",
          },
          {
            label: "Elevation gain",
            value: totals.ascent ? `${Math.round(totals.ascent)} m` : "—",
          },
        ].map((item, i) => (
          <View
            key={item.label}
            style={{
              flex: 1,
              paddingHorizontal: 8,
              alignItems: "center",
              justifyContent: "center",
              borderLeftWidth: i ? 1 : 0,
              borderLeftColor: p.border,
            }}
          >
            <T
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontSize: 22,
                lineHeight: 26,
                fontWeight: "600",
                textAlign: "center",
              }}
            >
              {item.value}
            </T>
            <T
              style={{
                fontSize: 11,
                lineHeight: 14,
                color: p.muted,
                textAlign: "center",
              }}
            >
              {item.label}
            </T>
          </View>
        ))}
      </View>
      <Sheet title="Base map" visible={layers} onClose={() => setLayers(false)}>
        {(["standard", "satellite", "hybrid"] as const).map((value) => (
          <Press
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: layer === value }}
            onPress={() => {
              setLayer(value);
              setLayers(false);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 12,
              gap: 14,
            }}
          >
            <Icon name={layer === value ? "checkmark-circle" : "map-outline"} />
            <T style={{ textTransform: "capitalize" }}>{value}</T>
          </Press>
        ))}
      </Sheet>
    </View>
  );
}
