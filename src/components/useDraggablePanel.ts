import { useEffect, useRef, useState } from "react";
import { PanResponder } from "react-native";
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

// The header always drags. Content drags down only at its scroll boundary,
// so vertical lists and horizontal route options keep their own gestures.
export function useDraggablePanel({
  height,
  minHeight,
  maxHeight,
  collapsed,
  onCollapseChange,
}: {
  height: number;
  minHeight: number;
  maxHeight: number;
  collapsed: boolean;
  onCollapseChange: (collapsed: boolean) => void;
}) {
  const size = useSharedValue(height);
  const offset = useRef(0);
  const latest = useRef({
    height,
    minHeight,
    maxHeight,
    collapsed,
    onCollapseChange,
  });
  useEffect(() => {
    latest.current = {
      height,
      minHeight,
      maxHeight,
      collapsed,
      onCollapseChange,
    };
  }, [height, minHeight, maxHeight, collapsed, onCollapseChange]);
  const start = useRef(height);
  const config = {
    duration: 360,
    easing: Easing.inOut(Easing.cubic),
    reduceMotion: ReduceMotion.System,
  };
  useEffect(() => {
    size.value = withTiming(height, {
      duration: 360,
      easing: Easing.inOut(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [height, size]);
  const create = (header: boolean) =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        Math.abs(gesture.dy) > 8 &&
        Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.3 &&
        (header ||
          latest.current.collapsed ||
          (gesture.dy > 0 && offset.current <= 1)),
      onPanResponderGrant: () => {
        cancelAnimation(size);
        start.current = size.value;
      },
      onPanResponderMove: (_, gesture) => {
        size.value = Math.max(
          latest.current.minHeight,
          Math.min(latest.current.maxHeight, start.current - gesture.dy),
        );
      },
      onPanResponderRelease: (_, gesture) => {
        const next =
          Math.abs(gesture.dy) > 40 || Math.abs(gesture.vy) > 0.5
            ? gesture.dy > 0
            : latest.current.collapsed;
        size.value = withTiming(
          next === latest.current.collapsed
            ? latest.current.height
            : next
              ? latest.current.minHeight
              : latest.current.maxHeight,
          config,
        );
        latest.current.onCollapseChange(next);
      },
      onPanResponderTerminate: () => {
        size.value = withTiming(latest.current.height, config);
      },
      onPanResponderTerminationRequest: () => false,
    });
  // Callbacks read refs only during touch events; creation does not read them.
  // eslint-disable-next-line react-hooks/refs
  const [contentPan] = useState(() => create(false));
  // eslint-disable-next-line react-hooks/refs
  const [headerPan] = useState(() => create(true));
  return {
    animatedStyle: useAnimatedStyle(() => ({ height: size.value })),
    panHandlers: contentPan.panHandlers,
    headerPanHandlers: headerPan.panHandlers,
    onScroll: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      offset.current = Math.max(0, event.nativeEvent.contentOffset.y);
    },
  };
}
