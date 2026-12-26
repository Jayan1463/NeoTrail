import { Text, View } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { TrackPoint } from "../model/hike";

// Keep labels on opposite sides of the endpoints, including out-and-back hikes.
export function endpointBelow(points: TrackPoint[], index: number) {
  return (
    points.length > 1 &&
    (index === 0) === points[0].latitude <= points[1].latitude
  );
}

export function Endpoint({ start, below }: { start: boolean; below: boolean }) {
  const ink = start ? "#205338" : "#AB361B";
  const label = start ? "Start" : "Destination";
  return (
    <View
      collapsable={false}
      accessibilityLabel={label}
      style={{
        height: 68,
        width: start ? 82 : 122,
        alignItems: "center",
        flexDirection: below ? "column-reverse" : "column",
      }}
    >
      <View
        style={{
          backgroundColor: ink,
          borderRadius: 18,
          borderWidth: 2,
          borderColor: "white",
          height: 34,
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: 4,
          paddingRight: 10,
          gap: 5,
          shadowColor: "#161912",
          shadowOpacity: 0.26,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#fffaf1",
          }}
        >
          <MaterialCommunityIcons
            name={start ? "play" : "flag-checkered"}
            color={ink}
            size={start ? 18 : 16}
          />
        </View>
        <Text
          allowFontScaling={false}
          style={{ color: "white", fontSize: 13, fontWeight: "700" }}
        >
          {label}
        </Text>
      </View>
      <View
        style={{
          height: 20,
          width: 4,
          borderColor: "white",
          borderLeftWidth: 1,
          borderRightWidth: 1,
          backgroundColor: ink,
        }}
      />
      <View
        style={{
          width: 14,
          height: 14,
          borderRadius: 7,
          borderWidth: 3,
          borderColor: "white",
          backgroundColor: ink,
        }}
      />
    </View>
  );
}
