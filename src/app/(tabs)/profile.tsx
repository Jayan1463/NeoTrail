import { View } from "react-native";
import { router } from "expo-router";
import { useTrail } from "../../state/TrailStore";
import { Button, Icon, Page, RoundButton, T, s } from "../../components/UI";
import { trackStats } from "../../model/hike";

export default function Profile() {
  const { data, palette: p } = useTrail();
  const total = data.hikes.reduce(
    (v, h) => {
      const s = trackStats(h.points, h.segmentStarts);
      return { distance: v.distance + s.distance, ascent: v.ascent + s.ascent };
    },
    { distance: 0, ascent: 0 },
  );
  return (
    <Page
      title="My profile"
      actions={
        <RoundButton
          name="settings-outline"
          label="Settings"
          onPress={() => router.push("/settings")}
        />
      }
    >
      <View style={[s.row, { marginBottom: 28 }]}>
        <View
          style={{
            width: 73,
            height: 73,
            backgroundColor: p.raised,
            borderRadius: 40,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="person" size={36} color={p.muted} />
        </View>
        <View style={{ flex: 1 }}>
          <T style={s.heading}>{data.preferences.name}</T>
          <T style={{ color: p.muted, fontSize: 14, marginTop: 4 }}>
            Your NeoTrail journal
          </T>
        </View>
      </View>
      <View
        style={{
          backgroundColor: p.surface,
          padding: 18,
          borderRadius: 20,
          marginBottom: 28,
          gap: 8,
        }}
      >
        <Icon name="leaf-outline" />
        <T style={{ fontWeight: "600" }}>Made for your days outside</T>
        <T style={{ color: p.muted, fontSize: 15, lineHeight: 22 }}>
          Your hikes and routes stay on this device. Keep a GPX copy of the
          trails that matter to you.
        </T>
      </View>
      <View style={{ gap: 12, marginBottom: 24 }}>
        <Button title="Safety centre" onPress={() => router.push("/safety")} />
        <Button
          title="Terrain & offline data"
          secondary
          onPress={() => router.push("/terrain")}
        />
        <Button
          title="Explore nearby trails"
          secondary
          onPress={() => router.push("/explore")}
        />
      </View>
      <T style={{ fontWeight: "700", fontSize: 21, marginBottom: 16 }}>
        All time
      </T>
      <View
        style={{
          backgroundColor: p.text,
          borderRadius: 28,
          padding: 24,
          marginBottom: 12,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T style={{ color: p.background, fontSize: 13 }}>ELEVATION GAIN</T>
          <Icon name="triangle" color={p.gold} />
        </View>
        <T
          style={{
            fontSize: 66,
            fontWeight: "600",
            color: p.background,
            marginTop: 12,
          }}
        >
          {data.hikes.length ? `${Math.round(total.ascent)} m` : "—"}
        </T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {[
          { label: "Hikes", value: data.hikes.length },
          {
            label: "Distance",
            value: total.distance
              ? `${(total.distance / 1000).toFixed(1)} km`
              : "—",
          },
          { label: "Routes", value: data.routes.length },
          {
            label: "Time outside",
            value: `${Math.floor(data.hikes.reduce((s, h) => s + h.durationSeconds, 0) / 3600)} h`,
          },
        ].map((item) => (
          <View
            key={item.label}
            style={{
              width: "48.3%",
              borderRadius: 26,
              backgroundColor: p.surface,
              borderWidth: 1,
              borderColor: p.border,
              padding: 16,
              minHeight: 100,
            }}
          >
            <T style={{ fontSize: 33, fontWeight: "600" }}>{item.value}</T>
            <T style={{ color: p.muted, marginTop: 5 }}>{item.label}</T>
          </View>
        ))}
      </View>
    </Page>
  );
}
