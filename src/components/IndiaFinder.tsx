import { useMemo, useState } from "react";
import { Keyboard, View } from "react-native";
import type { TrackPoint } from "../model/hike";
import {
  categories,
  findIndiaPlaces,
  type Category,
} from "../services/geocoding/indiaPlaces";
import { useTrail } from "../state/TrailStore";
import { Press, T } from "./UI";

const advice = {
  Help: "Emergency facilities. Availability unverified.",
  Rest: "Campsites, huts and shelters. Check access and overnight permission.",
  Water: "Springs and drinking water points. Potability and flow unverified.",
  Places: "Cities, towns, districts, peaks and viewpoints.",
};

const filters: Record<Category, Record<string, string[]>> = {
  Places: {},
  Help: {
    Hospital: ["hospital"],
    Police: ["police"],
    Response: [
      "fire_station",
      "ambulance_station",
      "disaster_response",
      "mountain_rescue_station",
      "rescue_station",
    ],
  },
  Water: { Spring: ["spring"], "Drinking water": ["drinking_water"] },
  Rest: {
    Camp: ["camp_site"],
    Hut: ["alpine_hut", "wilderness_hut"],
    Shelter: ["shelter"],
  },
};

export function IndiaFinder({
  points,
  query,
  onPick,
  disabled,
}: {
  points: TrackPoint[];
  query: string;
  onPick: (point: TrackPoint) => void;
  disabled: boolean;
}) {
  const { palette: p } = useTrail();
  const [group, setGroup] = useState<Category>();
  const [filter, setFilter] = useState("");
  const origin = points.at(-1);
  const results = useMemo(
    () =>
      group
        ? findIndiaPlaces(group, query, origin, filters[group][filter])
        : [],
    [group, query, origin, filter],
  );
  const hint =
    group === "Places"
      ? query.trim().length < 2
        ? "Enter at least two letters above."
        : ""
      : !origin
        ? "Choose a start on the map or search Places first."
        : "";
  return (
    <View style={{ gap: 6 }}>
      <T style={{ fontSize: 13, color: p.muted }}>Offline · India</T>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {categories.map((item) => (
          <Press
            key={item}
            testID={"india-" + item}
            accessibilityRole="button"
            accessibilityState={{ selected: item === group }}
            disabled={disabled}
            onPress={() => {
              Keyboard.dismiss();
              setFilter("");
              setGroup(item === group ? undefined : item);
            }}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 14,
              backgroundColor: item === group ? p.text : p.raised,
            }}
          >
            <T
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: item === group ? p.background : p.text,
              }}
            >
              {item}
            </T>
          </Press>
        ))}
      </View>
      {group && group !== "Places" && origin && (
        <View style={{ flexDirection: "row", gap: 14, flexWrap: "wrap" }}>
          {["All", ...Object.keys(filters[group])].map((option) => (
            <Press
              accessibilityRole="button"
              key={option}
              onPress={() => setFilter(option === "All" ? "" : option)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <T
                style={{
                  fontSize: 14,
                  fontWeight: "600",
                  color: option === (filter || "All") ? p.text : p.muted,
                  textDecorationLine:
                    option === (filter || "All") ? "underline" : "none",
                }}
              >
                {option}
              </T>
            </Press>
          ))}
        </View>
      )}
      {group && (
        <>
          <T style={{ fontSize: 13, color: p.muted }}>
            {advice[group]}{" "}
            {hint ||
              (group !== "Places"
                ? "Within 50 km of " +
                  (points.length === 2 ? "destination" : "start") +
                  ", straight line."
                : "")}
          </T>
          {!hint && !results.length && (
            <T>No mapped matches in this extract.</T>
          )}
          {!!results.length && (
            <T style={{ fontSize: 13, fontWeight: "600" }}>
              {points.length === 0
                ? "Set start"
                : points.length === 1
                  ? "Set destination"
                  : "Replace destination"}
            </T>
          )}
          {results.map(({ name, kind, latitude, longitude, km }, i) => (
            <Press
              key={i}
              accessibilityRole="button"
              testID={"india-result-" + i}
              disabled={disabled}
              onPress={() => {
                Keyboard.dismiss();
                setGroup(undefined);
                onPick({ latitude, longitude });
              }}
              style={{
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderColor: p.border,
              }}
            >
              <T style={{ fontWeight: "600", fontSize: 16 }}>
                {name}
                {km !== undefined ? " · " + km.toFixed(2) + " km" : ""}
              </T>
              <T style={{ fontSize: 13, color: p.muted }}>
                {kind} · {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </T>
            </Press>
          ))}
          <T style={{ fontSize: 12, color: p.muted }}>
            © OpenStreetMap contributors · ODbL · Dec 2026{"\n"}
            openstreetmap.org/copyright · Approximate locations
          </T>
        </>
      )}
    </View>
  );
}
