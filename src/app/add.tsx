import { closeScreen } from "../services/navigation/closeScreen";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { useTrail } from "../state/TrailStore";
import { Button, Icon, Page, Press, RoundButton, T, s } from "../components/UI";
import { Hike, trackStats } from "../model/hike";
import { pickGpx } from "../services/gpx";

export default function Add() {
  const { palette: p, save } = useTrail();
  const [today] = useState(() => new Date().toISOString());
  const [hike, setHike] = useState<Hike | null>(null),
    [name, setName] = useState(""),
    [notes, setNotes] = useState(""),
    [step, setStep] = useState(0),
    [rating, setRating] = useState(0),
    [busy, setBusy] = useState(false);
  async function pick() {
    setBusy(true);
    try {
      const h = await pickGpx();
      if (h) {
        setHike(h);
        setName(h.name);
      }
    } catch (e) {
      Alert.alert(
        "Could not import hike",
        e instanceof Error ? e.message : "Try another file.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function finish() {
    if (!hike || !name.trim()) return;
    setBusy(true);
    try {
      const h = { ...hike, name: name.trim(), notes, rating };
      await save(h, "hikes");
      router.replace({
        pathname: "/hike/[id]",
        params: { id: h.id, kind: "hikes" },
      });
    } catch (e) {
      Alert.alert("Could not save", String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <Page
        title="New hike"
        actions={
          <RoundButton
            name="close"
            label="Close"
            onPress={() => closeScreen("/journal")}
          />
        }
      >
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 22 }}>
          {["Trail", "Notes"].map((label, i) => (
            <View key={label} style={{ flex: 1, gap: 6 }}>
              <View
                style={{
                  height: 4,
                  borderRadius: 3,
                  backgroundColor: step >= i ? p.text : p.raised,
                }}
              />
              <T style={{ color: step >= i ? p.text : p.muted, fontSize: 13 }}>
                {label}
              </T>
            </View>
          ))}
        </View>
        <T style={s.heading}>
          {step === 0 ? "Trail details" : "Make it memorable"}
        </T>
        <T
          style={{
            color: p.muted,
            fontSize: 15,
            marginTop: 4,
            marginBottom: 24,
          }}
        >
          {step === 0
            ? "Import your track and fill in the basics."
            : "A few words to remember your day."}
        </T>
        {step === 0 ? (
          <>
            <Press
              accessibilityRole="button"
              accessibilityLabel="Import a GPX file"
              disabled={busy}
              onPress={() => void pick()}
              style={{
                minHeight: 182,
                borderRadius: 20,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: p.muted,
                backgroundColor: p.surface,
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: 20,
              }}
            >
              <Icon
                name={
                  hike ? "checkmark-circle-outline" : "document-attach-outline"
                }
                size={38}
              />
              <T style={{ fontWeight: "600" }}>
                {busy
                  ? "Reading track…"
                  : hike
                    ? "Track imported"
                    : "Import a GPX file"}
              </T>
              <T style={{ fontSize: 14, color: p.muted }}>
                {hike
                  ? `${hike.points.length} points · ${(trackStats(hike.points, hike.segmentStarts).distance / 1000).toFixed(1)} km`
                  : "Tap to browse your files"}
              </T>
            </Press>
            <T style={[s.label, { marginTop: 24 }]}>Trail name</T>
            <TextInput
              accessibilityLabel="Trail name"
              value={name}
              onChangeText={setName}
              placeholder="Give your hike a name"
              placeholderTextColor={p.muted}
              style={[
                s.field,
                {
                  backgroundColor: p.surface,
                  borderColor: p.muted,
                  color: p.text,
                },
              ]}
            />
            <T style={{ fontSize: 13, color: p.muted, marginTop: 8 }}>
              The name you’ll see in your journal.
            </T>
            <View
              style={{
                marginVertical: 30,
                flexDirection: "row",
                justifyContent: "space-between",
              }}
            >
              <T>Hike date</T>
              <T style={{ color: p.muted }}>
                {new Date(hike?.date ?? today).toLocaleDateString()}
              </T>
            </View>
            <Button
              title="Continue"
              disabled={!hike || !name.trim() || busy}
              onPress={() => setStep(1)}
            />
          </>
        ) : (
          <>
            <T style={s.label}>How was your day?</T>
            <View style={{ flexDirection: "row", gap: 12, marginBottom: 24 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Press
                  key={n}
                  onPress={() => setRating(n)}
                  accessibilityRole="radio"
                  accessibilityLabel={`${n} stars`}
                  accessibilityState={{ checked: rating === n }}
                  style={{
                    minHeight: 44,
                    minWidth: 44,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Icon
                    name={n <= rating ? "star" : "star-outline"}
                    color={p.gold}
                    size={32}
                  />
                </Press>
              ))}
            </View>
            <T style={s.label}>Notes</T>
            <TextInput
              multiline
              accessibilityLabel="Hike notes"
              value={notes}
              onChangeText={setNotes}
              placeholder="The view, the weather, a moment to remember…"
              placeholderTextColor={p.muted}
              style={[
                s.field,
                {
                  paddingTop: 14,
                  minHeight: 150,
                  textAlignVertical: "top",
                  backgroundColor: p.surface,
                  borderColor: p.border,
                  color: p.text,
                  marginBottom: 24,
                },
              ]}
            />
            <Button
              title={busy ? "Saving…" : "Save hike"}
              disabled={busy}
              onPress={() => void finish()}
            />
            <View style={{ marginTop: 12 }}>
              <Button
                title="Back to trail"
                secondary
                onPress={() => setStep(0)}
              />
            </View>
          </>
        )}
      </Page>
    </KeyboardAvoidingView>
  );
}
