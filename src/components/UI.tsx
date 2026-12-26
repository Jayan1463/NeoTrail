import React from "react";
import {
  Pressable,
  PressableProps,
  ScrollView,
  StyleSheet,
  Text,
  TextProps,
  View,
  ViewStyle,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { useTrail } from "../state/TrailStore";

export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export function Icon({
  name,
  size = 24,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { palette: p } = useTrail();
  return <Ionicons name={name} size={size} color={color ?? p.text} />;
}
export function T({ style, ...props }: TextProps) {
  const { palette: p } = useTrail();
  return <Text {...props} style={[{ color: p.text, fontSize: 17 }, style]} />;
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
export function Press({
  children,
  style,
  ...props
}: PressableProps & { style?: ViewStyle | ViewStyle[] }) {
  const scale = useSharedValue(1),
    reduced = useReducedMotion();
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return (
    <AnimatedPressable
      {...props}
      style={[style, animated]}
      onPressIn={(e) => {
        scale.set(withTiming(reduced ? 1 : 0.97, { duration: 90 }));
        props.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: 140 }));
        props.onPressOut?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
export function RoundButton({
  name,
  label,
  onPress,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
}) {
  const { palette: p } = useTrail();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`control-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      onPress={onPress}
      style={{
        width: 46,
        height: 46,
        borderRadius: 24,
        backgroundColor: p.glass,
        borderWidth: 1,
        borderColor: p.border,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={name} />
    </Press>
  );
}
export function Button({
  title,
  onPress,
  secondary,
  disabled,
  icon,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  icon?: IconName;
}) {
  const { palette: p } = useTrail();
  return (
    <Press
      testID={`button-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 53,
        paddingVertical: 13,
        paddingHorizontal: 18,
        borderRadius: 30,
        backgroundColor: secondary
          ? "transparent"
          : disabled
            ? p.raised
            : p.text,
        borderWidth: secondary ? 1 : 0,
        borderColor: p.muted,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 10,
      }}
    >
      {icon && (
        <Icon name={icon} color={secondary ? p.text : p.background} size={22} />
      )}
      <T
        style={{
          color: secondary ? p.text : disabled ? p.muted : p.background,
          fontWeight: "600",
          fontSize: 18,
        }}
      >
        {title}
      </T>
    </Press>
  );
}
export function Page({
  title,
  children,
  actions,
  back,
  scroll = true,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  back?: () => void;
  scroll?: boolean;
}) {
  const { palette: p, error } = useTrail(),
    insets = useSafeAreaInsets();
  const content = (
    <>
      <View
        style={{
          height: 52,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {back ? (
          <RoundButton name="chevron-back" label="Back" onPress={back} />
        ) : (
          <View />
        )}
        <View style={{ flex: 1, marginRight: __DEV__ ? 54 : 0, justifyContent: "flex-end", flexDirection: "row", alignItems: "center", gap: 10 }}>
          {actions}
        </View>
      </View>
      <T accessibilityRole="header" style={s.title}>
        {title}
      </T>
      {error && (
        <T
          accessibilityRole="alert"
          style={{ marginBottom: 12, color: p.accent }}
        >
          {error}
        </T>
      )}
      {children}
    </>
  );
  return (
    <View
      style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}
    >
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 16 }}>{content}</View>
      )}
    </View>
  );
}
export function Contours({
  height = 235,
  color,
  route = false,
}: {
  height?: number;
  color?: string;
  route?: boolean;
}) {
  const { palette: p } = useTrail();
  const paths = Array.from({ length: 8 }, (_, ring) => {
    const r = 12 + ring * 19;
    return (
      Array.from({ length: 81 }, (_, step) => {
        const a = (step / 80) * Math.PI * 2;
        const radius =
          r *
          (1 + 0.1 * Math.sin(3 * a + ring * 0.19) + 0.045 * Math.cos(7 * a));
        return `${step === 0 ? "M" : "L"}${(208 + radius * Math.cos(a)).toFixed(2)},${(131 + radius * 0.68 * Math.sin(a)).toFixed(2)}`;
      }).join(" ") + " Z"
    );
  });
  return (
    <Svg width="100%" height={height} viewBox="0 0 360 250" accessible={false}>
      {paths.map((d, i) => (
        <Path
          key={i}
          d={d}
          fill="none"
          stroke={color ?? p.muted}
          strokeOpacity={0.38}
          strokeWidth={0.85}
        />
      ))}
      {route && (
        <Path
          d="M -10 170 Q 45 190 85 130 T 190 88 T 300 25"
          fill="none"
          stroke={p.accent}
          strokeWidth={5}
          strokeLinecap="round"
        />
      )}
    </Svg>
  );
}
export const s = StyleSheet.create({
  title: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: "700",
    letterSpacing: -0.8,
    marginTop: 8,
    marginBottom: 18,
  },
  heading: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  muted: { fontSize: 17, lineHeight: 25 },
  card: { borderRadius: 28, padding: 20, borderWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  field: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  label: { fontSize: 15, fontWeight: "600", marginBottom: 8 },
  section: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.7,
    marginTop: 30,
    marginBottom: 10,
  },
});
