import { closeScreen } from "../../services/navigation/closeScreen";
import { useState } from "react";
import { Alert, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Page, Press, T } from "../../components/UI";
import { useTrail } from "../../state/TrailStore";
import type { Hike } from "../../model/hike";
export default function Edit() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>(),
    { data, ready } = useTrail();
  const collection = kind === "routes" ? "routes" : "hikes";
  const hike = data[collection].find((h) => h.id === id);
  if (!hike)
    return (
      <Page
        title={ready ? "Trail unavailable" : "Loading…"}
        back={() =>
          closeScreen(collection === "routes" ? "/routes" : "/journal")
        }
      >
        {null}
      </Page>
    );
  return <EditForm key={hike.id} hike={hike} collection={collection} />;
}
function EditForm({
  hike,
  collection,
}: {
  hike: Hike;
  collection: "hikes" | "routes";
}) {
  const { palette: p, save, remove } = useTrail();
  const [name, setName] = useState(hike.name),
    [notes, setNotes] = useState(hike.notes),
    [rating, setRating] = useState(hike.rating),
    [busy, setBusy] = useState(false);
  async function commit() {
    setBusy(true);
    try {
      await save({ ...hike, name: name.trim(), notes, rating }, collection);
      closeScreen(collection === "routes" ? "/routes" : "/journal");
    } catch (e) {
      Alert.alert("Could not save", String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title="Edit trail"
      back={() => closeScreen(collection === "routes" ? "/routes" : "/journal")}
    >
      <View style={{ gap: 18 }}>
        <T>Name</T>
        <TextInput
          accessibilityLabel="Trail name"
          value={name}
          onChangeText={setName}
          style={{
            color: p.text,
            backgroundColor: p.raised,
            padding: 16,
            borderRadius: 20,
          }}
        />
        <T>Field notes</T>
        <TextInput
          accessibilityLabel="Trail notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{
            color: p.text,
            backgroundColor: p.raised,
            padding: 16,
            borderRadius: 20,
            minHeight: 150,
            textAlignVertical: "top",
          }}
        />
        <T>Rating</T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[0, 1, 2, 3, 4, 5].map((value) => (
            <Press
              key={value}
              onPress={() => setRating(value)}
              style={{
                padding: 12,
                borderRadius: 14,
                backgroundColor: rating === value ? p.accent : p.raised,
              }}
            >
              <T style={{ color: rating === value ? "#fff" : p.text }}>
                {value}
              </T>
            </Press>
          ))}
        </View>
        <Button
          title={busy ? "Saving…" : "Save changes"}
          disabled={busy || !name.trim()}
          onPress={() => void commit()}
        />
        <Button
          title="Delete from library"
          secondary
          disabled={busy}
          onPress={() =>
            Alert.alert(
              "Delete this trail?",
              "This removes this local copy. Export GPX first if you need a backup.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () => {
                    setBusy(true);
                    void remove(hike.id, collection)
                      .then(() =>
                        router.replace(
                          collection === "routes" ? "/routes" : "/journal",
                        ),
                      )
                      .catch((e) => {
                        Alert.alert("Could not delete", String(e));
                        setBusy(false);
                      });
                  },
                },
              ],
            )
          }
        />
      </View>
    </Page>
  );
}
