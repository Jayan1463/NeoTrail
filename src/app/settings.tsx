import { closeScreen } from "../services/navigation/closeScreen";
import { Alert, TextInput, View } from "react-native";
import { useState } from "react";
import { useTrail } from "../state/TrailStore";
import { Button, Icon, Page, Press, T, s } from "../components/UI";

export default function Settings() {
  const { data, palette: p, preferences } = useTrail(),
    [name, setName] = useState(data.preferences.name);
  const update = (value: Parameters<typeof preferences>[0]) =>
    preferences(value).catch((e) => Alert.alert("Could not save", String(e)));
  return (
    <Page title="Settings" back={() => closeScreen("/profile")}>
      <T style={s.section}>YOUR PROFILE</T>
      <View
        style={[
          s.card,
          { backgroundColor: p.surface, borderColor: p.border, gap: 12 },
        ]}
      >
        <T style={s.label}>Your name</T>
        <TextInput
          accessibilityLabel="Your name"
          value={name}
          onChangeText={setName}
          style={[
            s.field,
            {
              color: p.text,
              backgroundColor: p.background,
              borderColor: p.border,
            },
          ]}
          maxLength={40}
        />
        <Button
          title="Save name"
          disabled={!name.trim()}
          onPress={() => void update({ name: name.trim() })}
        />
      </View>
      <T style={s.section}>APPEARANCE</T>
      <View
        style={[s.card, { backgroundColor: p.surface, borderColor: p.border }]}
      >
        {(["auto", "light", "dark"] as const).map((value) => (
          <Press
            key={value}
            accessibilityRole="radio"
            accessibilityState={{
              checked: data.preferences.appearance === value,
            }}
            onPress={() => void update({ appearance: value })}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 50,
            }}
          >
            <T style={{ textTransform: "capitalize" }}>
              {value === "auto" ? "Match device" : value}
            </T>
            <Icon
              name={
                data.preferences.appearance === value
                  ? "checkmark-circle"
                  : "ellipse-outline"
              }
            />
          </Press>
        ))}
      </View>
      <T style={s.section}>YOUR DATA</T>
      <View
        style={[
          s.card,
          { backgroundColor: p.surface, borderColor: p.border, gap: 10 },
        ]}
      >
        <Icon name="phone-portrait-outline" />
        <T style={{ fontWeight: "600" }}>Stored on this iPhone</T>
        <T style={{ color: p.muted, lineHeight: 23 }}>
          NeoTrail saves your journal and GPX library locally. Export a GPX from
          any hike to keep your own backup.
        </T>
      </View>
      <T style={s.section}>ABOUT</T>
      <T style={{ color: p.muted, lineHeight: 24 }}>
        NeoTrail 1.0 · Independently built for your days outside.
      </T>
    </Page>
  );
}
