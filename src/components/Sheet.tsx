import { useEffect } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTrail } from "../state/TrailStore";
import { RoundButton, T } from "./UI";
import { motion } from "../theme/design";

export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { palette: p } = useTrail(),
    { height } = useWindowDimensions(),
    insets = useSafeAreaInsets(),
    reduced = useReducedMotion();
  const offset = useSharedValue(0);
  useEffect(() => {
    if (visible) offset.set(0);
  }, [visible, offset]);
  const pan = Gesture.Pan()
    .runOnJS(true)
    .onUpdate((e) => {
      offset.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) onClose();
      else offset.set(reduced ? 0 : withSpring(0, motion.spring));
    });
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? "none" : "slide"}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityLabel="Dismiss sheet"
          onPress={onClose}
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#00000030",
          }}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            {
              maxHeight: height * 0.82,
              minHeight: height * 0.4,
              borderTopLeftRadius: 32,
              borderTopRightRadius: 32,
              backgroundColor: p.background,
              paddingBottom: insets.bottom + 16,
            },
            animated,
          ]}
        >
          <GestureDetector gesture={pan}>
            <View
              accessible
              accessibilityLabel="Drag to dismiss"
              style={{ paddingTop: 9, paddingBottom: 10 }}
            >
              <View
                style={{
                  width: 44,
                  height: 5,
                  borderRadius: 3,
                  alignSelf: "center",
                  backgroundColor: p.muted,
                  opacity: 0.4,
                }}
              />
              <View
                style={{
                  paddingHorizontal: 20,
                  marginTop: 14,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <T
                  accessibilityRole="header"
                  style={{ fontSize: 28, fontWeight: "700", flex: 1 }}
                >
                  {title}
                </T>
                <RoundButton
                  name="close"
                  label="Close sheet"
                  onPress={onClose}
                />
              </View>
            </View>
          </GestureDetector>
          <ScrollView
            contentContainerStyle={{ padding: 20, gap: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
