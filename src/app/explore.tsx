import { closeScreen } from "../services/navigation/closeScreen";
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import * as Location from "expo-location";
import { Button, Page, Press, RoundButton, T } from "../components/UI";
import { useTrail } from "../state/TrailStore";
import {
  DiscoveredTrail,
  fetchNearbyDiscoveredTrails,
} from "../services/explore/trailDiscovery";

function discoveryId(id: string) {
  return `osm-${id}-${Date.now()}`;
}
export default function Explore() {
  const { palette: p, save } = useTrail();
  const [trails, setTrails] = useState<DiscoveredTrail[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      "Find paths and tracks around your current position.",
    );
  async function discover() {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted)
        throw new Error("Allow location to find nearby trails.");
      const fix = await Location.getCurrentPositionAsync({});
      const results = await fetchNearbyDiscoveredTrails(fix.coords);
      setTrails(results);
      setMessage(
        `${results.length} paths and tracks from OpenStreetMap · access and conditions are unverified.`,
      );
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function handleOpen(trail: DiscoveredTrail) {
    setBusy(true);
    try {
      const id = discoveryId(trail.id);
      await save(
        {
          id,
          name: trail.segment.name,
          date: new Date().toISOString(),
          points: trail.segment.coordinates.map(([latitude, longitude]) => ({
            latitude,
            longitude,
          })),
          durationSeconds: 0,
          notes: "OpenStreetMap geometry. Verify local access and conditions.",
          tags: [trail.category],
          rating: 0,
        },
        "routes",
      );
      router.push({ pathname: "/hike/[id]", params: { id, kind: "routes" } });
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title="Explore nearby"
      actions={
        <RoundButton
          name="close"
          label="Close nearby trails"
          onPress={() => closeScreen("/map")}
        />
      }
    >
      <Button
        title={busy ? "Finding trails…" : "Find nearby trails"}
        disabled={busy}
        onPress={() => void discover()}
      />
      <T
        accessibilityLiveRegion="polite"
        style={{ color: p.muted, marginVertical: 18 }}
      >
        {message}
      </T>
      {trails.map((trail) => (
        <Press
          key={trail.id}
          disabled={busy}
          onPress={() => void handleOpen(trail)}
          style={{
            backgroundColor: p.surface,
            padding: 20,
            borderRadius: 26,
            marginBottom: 12,
          }}
        >
          <T style={{ fontSize: 20, fontWeight: "700" }}>
            {trail.segment.name}
          </T>
          <View style={{ marginTop: 8 }}>
            <T style={{ color: p.muted }}>
              {trail.category} ·{" "}
              {(trail.segment.distanceMeters / 1000).toFixed(2)} km ·{" "}
              {Math.round(trail.distanceFromCenterMeters ?? 0)} m away
            </T>
          </View>
        </Press>
      ))}
    </Page>
  );
}
