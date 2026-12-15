import { forwardRef, useImperativeHandle } from "react";
import { View } from "react-native";
import { Icon, T } from "./UI";
import type { MapHandle, TrailMapProps } from "./trailMapTypes";
export type { MapHandle, TrailMapProps } from "./trailMapTypes";
export const TrailMap = forwardRef<MapHandle, TrailMapProps>(
  function TrailMap(_props, ref) {
    useImperativeHandle(ref, () => ({ center: () => {}, fit: () => {} }));
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
        }}
      >
        <Icon name="map-outline" size={50} />
        <T>Open NeoTrail on iPhone to use the map.</T>
      </View>
    );
  },
);
