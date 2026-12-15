import { View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { TrackPoint, distanceMeters } from "../model/hike";
import { useTrail } from "../state/TrailStore";
import { T } from "./UI";
export function ElevationProfile({ points }: { points: TrackPoint[] }) {
  const { palette: p } = useTrail();
  const samples: { distance: number; elevation: number }[] = [];
  let distance = 0;
  points.forEach((point, i) => {
    if (i) distance += distanceMeters(points[i - 1], point);
    if (Number.isFinite(point.elevation))
      samples.push({ distance, elevation: point.elevation! });
  });
  if (samples.length < 2)
    return (
      <T style={{ color: p.muted, marginBottom: 20 }}>
        Elevation profile unavailable for this track.
      </T>
    );
  const min = samples.reduce((n, s) => Math.min(n, s.elevation), Infinity),
    max = samples.reduce((n, s) => Math.max(n, s.elevation), -Infinity);
  const step = Math.max(1, Math.ceil(samples.length / 400));
  const sampled = samples.filter(
    (_, i) => i % step === 0 || i === samples.length - 1,
  );
  const polyline = sampled
    .map(
      (s) =>
        `${8 + (s.distance / Math.max(1, distance)) * 304},${100 - ((s.elevation - min) / Math.max(1, max - min)) * 88}`,
    )
    .join(" ");
  return (
    <View
      accessible
      accessibilityLabel={`Elevation profile, minimum ${Math.round(min)} meters, maximum ${Math.round(max)} meters`}
      style={{
        backgroundColor: p.surface,
        borderRadius: 24,
        padding: 16,
        marginBottom: 20,
      }}
    >
      <T style={{ fontWeight: "700" }}>Elevation profile</T>
      <Svg width="100%" height={120} viewBox="0 0 320 112">
        <Polyline
          points={polyline}
          fill="none"
          stroke={p.accent}
          strokeWidth={3}
        />
      </Svg>
      <T style={{ color: p.muted, fontSize: 13 }}>
        {Math.round(min)}–{Math.round(max)} m · {(distance / 1000).toFixed(2)}{" "}
        km
      </T>
    </View>
  );
}
