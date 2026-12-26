import { closeScreen } from "../../services/navigation/closeScreen";
import { useLocalSearchParams, router } from "expo-router";
import { Alert, Share, View } from "react-native";
import { File, Paths } from "expo-file-system";
import { TrailMap } from "../../components/TrailMap";
import { Button, Page, RoundButton, T, s } from "../../components/UI";
import { useTrail } from "../../state/TrailStore";
import { ElevationProfile } from "../../components/ElevationProfile";
import { exportGpx, trackStats } from "../../model/hike";

export default function HikeDetail() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>(),
    { data, palette: p, ready } = useTrail();
  const h = data[kind === "routes" ? "routes" : "hikes"].find(
    (item) => item.id === id,
  );
  if (!h)
    return (
      <Page
        title={ready ? "Hike not found" : "Opening hike…"}
        back={() => closeScreen(kind === "routes" ? "/routes" : "/journal")}
      >
        <T>This trail is not available in your local library.</T>
      </Page>
    );
  const stats = trackStats(h.points, h.segmentStarts);
  async function exportFile() {
    if (!h) return;
    try {
      const file = new File(Paths.document, `${h.id}.gpx`);
      file.write(exportGpx(h));
      await Share.share({ url: file.uri, title: h.name, message: h.name });
    } catch {
      Alert.alert(
        "Could not export",
        "The GPX could not be shared. Please try again.",
      );
    }
  }
  return (
    <Page
      title={h.name}
      actions={
        <RoundButton
          name="create-outline"
          label="Edit route or hike"
          onPress={() =>
            router.push({
              pathname: "/edit/[id]",
              params: { id: h.id, kind: kind ?? "hikes" },
            })
          }
        />
      }
      back={() => closeScreen(kind === "routes" ? "/routes" : "/journal")}
    >
      <T style={{ color: p.muted, marginBottom: 20 }}>
        {new Date(h.date).toLocaleDateString(undefined, { dateStyle: "long" })}
      </T>
      <View
        style={{
          height: 260,
          overflow: "hidden",
          borderRadius: 28,
          backgroundColor: p.surface,
          marginBottom: 20,
        }}
      >
        <TrailMap
          points={h.points}
          segmentStarts={h.segmentStarts}
          bottomPadding={20}
        />
      </View>
      <View style={{ flexDirection: "row", gap: 12, marginBottom: 24 }}>
        {[
          {
            label: "Distance",
            value: `${(stats.distance / 1000).toFixed(1)} km`,
          },
          { label: "Elevation gain", value: `${Math.round(stats.ascent)} m` },
        ].map((item) => (
          <View
            key={item.label}
            style={{
              flex: 1,
              borderRadius: 24,
              padding: 18,
              backgroundColor: p.surface,
            }}
          >
            <T style={{ fontSize: 27, fontWeight: "700" }}>{item.value}</T>
            <T style={{ color: p.muted, fontSize: 13 }}>{item.label}</T>
          </View>
        ))}
      </View>
      <ElevationProfile points={h.points} />
      {h.terrain && (
        <View
          style={{
            backgroundColor: p.surface,
            borderRadius: 24,
            padding: 18,
            marginBottom: 20,
            gap: 8,
          }}
        >
          <T style={{ fontWeight: "700" }}>
            {h.terrain.difficultyClassification} · {h.terrain.profileLabel}
          </T>
          <T>
            +{h.terrain.elevationGainMeters} m / −
            {h.terrain.elevationLossMeters} m · maximum slope{" "}
            {h.terrain.maxSlopePercent}%
          </T>
          <T style={{ color: p.muted }}>{h.terrain.difficultyExplanation}</T>
        </View>
      )}
      {!!h.navigation?.steps.length && (
        <>
          <T style={s.heading}>Your path</T>
          {h.navigation.steps.map((step, i) => (
            <View
              key={i}
              style={{
                paddingVertical: 14,
                borderBottomWidth: 1,
                borderColor: p.border,
              }}
            >
              <T>
                {i + 1}. {step.instruction}
              </T>
              <T style={{ color: p.muted, fontSize: 13 }}>
                {Math.round(step.distanceMeters)} m
              </T>
            </View>
          ))}
        </>
      )}
      {!!h.notes && (
        <>
          <T style={s.heading}>Field notes</T>
          <T
            style={{
              color: p.muted,
              lineHeight: 25,
              marginTop: 10,
              marginBottom: 24,
            }}
          >
            {h.notes}
          </T>
        </>
      )}
      <Button
        title="Export GPX"
        icon="share-outline"
        onPress={() => void exportFile()}
      />
      <View style={{ marginTop: 12 }}>
        <Button
          title="Follow this path"
          secondary
          onPress={() =>
            router.push({ pathname: "/record", params: { route: h.id, kind } })
          }
        />
      </View>
    </Page>
  );
}
