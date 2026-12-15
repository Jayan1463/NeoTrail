import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useTrail } from "../state/TrailStore";
import { Button, Contours, Icon, Page, Press, RoundButton, T, s } from "./UI";
import { Sheet } from "./Sheet";
import { pickGpx } from "../services/gpx";
import { trackStats } from "../model/hike";

const sorts = [
  "Newest first",
  "Oldest first",
  "Highest rated",
  "Longest",
  "Most elevation",
] as const;
export function LibraryScreen({ kind }: { kind: "hikes" | "routes" }) {
  const { data, ready, palette: p, save } = useTrail(),
    journal = kind === "hikes";
  const [sort, setSort] = useState<(typeof sorts)[number]>("Newest first"),
    [sheet, setSheet] = useState<"sort" | "filter" | null>(null),
    [query, setQuery] = useState(""),
    [rating, setRating] = useState(0),
    [busy, setBusy] = useState(false);
  const items = useMemo(
    () =>
      data[kind]
        .filter(
          (h) =>
            h.name.toLowerCase().includes(query.toLowerCase()) &&
            h.rating >= rating,
        )
        .sort((a, b) =>
          sort === "Oldest first"
            ? a.date.localeCompare(b.date)
            : sort === "Highest rated"
              ? b.rating - a.rating
              : sort === "Longest"
                ? trackStats(b.points, b.segmentStarts).distance -
                  trackStats(a.points, a.segmentStarts).distance
                : sort === "Most elevation"
                  ? trackStats(b.points, b.segmentStarts).ascent -
                    trackStats(a.points, a.segmentStarts).ascent
                  : b.date.localeCompare(a.date),
        ),
    [data, kind, query, rating, sort],
  );
  async function importRoute() {
    setBusy(true);
    try {
      const h = await pickGpx();
      if (h) {
        await save(h, kind);
        router.push({ pathname: "/hike/[id]", params: { id: h.id, kind } });
      }
    } catch (e) {
      Alert.alert(
        "Could not import route",
        e instanceof Error ? e.message : "Try another GPX file.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Page
        title={journal ? "My journal" : "My library"}
        actions={
          <>
            {journal && (
              <T
                style={{
                  color: p.muted,
                  fontSize: 12,
                  fontWeight: "700",
                  marginRight: "auto",
                }}
              >
                NEOTRAIL
              </T>
            )}
            <View
              style={{
                flexDirection: "row",
                borderRadius: 24,
                backgroundColor: p.glass,
                borderWidth: 1,
                borderColor: p.border,
              }}
            >
              <RoundButton
                name="swap-vertical"
                label="Sort"
                onPress={() => setSheet("sort")}
              />
              {journal && (
                <RoundButton
                  name="filter"
                  label="Filters"
                  onPress={() => setSheet("filter")}
                />
              )}
              <RoundButton
                name="add"
                label={journal ? "Add a hike" : "Import GPX"}
                onPress={() =>
                  journal ? router.push("/add") : void importRoute()
                }
              />
            </View>
          </>
        }
      >
        {!ready ? (
          <ActivityIndicator
            color={p.text}
            accessibilityLabel="Loading library"
          />
        ) : data[kind].length === 0 ? (
          <>
            <Contours height={journal ? 225 : 216} />
            <View style={{ marginTop: journal ? 11 : 0, gap: 10 }}>
              <T style={s.heading}>
                Your {journal ? "journal" : "library"} is empty
              </T>
              <T style={[s.muted, { color: p.muted, marginBottom: 12 }]}>
                {journal
                  ? "Record a day outside or add a hike you’ve already completed."
                  : "Bring your GPX routes together, ready for your next day outside."}
              </T>
              <Button
                title={
                  journal
                    ? "Start a hike"
                    : busy
                      ? "Importing…"
                      : "Import a GPX track"
                }
                icon={journal ? undefined : "download-outline"}
                disabled={busy}
                onPress={() =>
                  journal ? router.push("/start") : void importRoute()
                }
              />
              {journal ? (
                <Button
                  title="Add a past hike"
                  secondary
                  onPress={() => router.push("/add")}
                />
              ) : (
                <T style={{ color: p.muted, fontSize: 13 }}>.gpx files</T>
              )}
            </View>
          </>
        ) : (
          <>
            <TextInput
              accessibilityLabel="Search library"
              placeholder="Search your trails"
              placeholderTextColor={p.muted}
              value={query}
              onChangeText={setQuery}
              style={[
                s.field,
                {
                  color: p.text,
                  backgroundColor: p.surface,
                  borderColor: p.border,
                  marginBottom: 16,
                },
              ]}
            />
            {items.length === 0 && (
              <T style={{ color: p.muted }}>
                No routes match your search or filters.
              </T>
            )}
            {items.map((h) => {
              const stats = trackStats(h.points, h.segmentStarts);
              return (
                <Press
                  key={h.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${h.name}`}
                  onPress={() =>
                    router.push({
                      pathname: "/hike/[id]",
                      params: { id: h.id, kind },
                    })
                  }
                  style={{
                    borderRadius: 26,
                    backgroundColor: p.surface,
                    marginBottom: 16,
                    overflow: "hidden",
                  }}
                >
                  <Contours height={120} route />
                  <View style={{ padding: 18, gap: 8 }}>
                    <T style={{ fontSize: 23, fontWeight: "700" }}>{h.name}</T>
                    <T style={{ color: p.muted, fontSize: 14 }}>
                      {new Date(h.date).toLocaleDateString()} ·{" "}
                      {(stats.distance / 1000).toFixed(1)} km ·{" "}
                      {Math.round(stats.ascent)} m ↑
                    </T>
                  </View>
                </Press>
              );
            })}
          </>
        )}
      </Page>
      <Sheet
        visible={sheet === "sort"}
        title="Sort"
        onClose={() => setSheet(null)}
      >
        {sorts.map((value) => (
          <Press
            key={value}
            onPress={() => {
              setSort(value);
              setSheet(null);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: sort === value }}
            style={{
              flexDirection: "row",
              paddingVertical: 10,
              alignItems: "center",
              gap: 14,
            }}
          >
            <Icon
              name={sort === value ? "checkmark-circle" : "ellipse-outline"}
            />
            <T>{value}</T>
          </Press>
        ))}
      </Sheet>
      <Sheet
        visible={sheet === "filter"}
        title="Filters"
        onClose={() => setSheet(null)}
      >
        <T style={s.label}>Minimum rating</T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <Press
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={n ? `${n} stars or more` : "Any rating"}
              accessibilityState={{ checked: rating === n }}
              onPress={() => setRating(n)}
              style={{
                minHeight: 44,
                minWidth: 42,
                padding: 10,
                backgroundColor: rating === n ? p.raised : p.surface,
                borderRadius: 12,
              }}
            >
              <T>{n || "All"}</T>
            </Press>
          ))}
        </View>
        <Button title="Show hikes" onPress={() => setSheet(null)} />
      </Sheet>
    </>
  );
}
