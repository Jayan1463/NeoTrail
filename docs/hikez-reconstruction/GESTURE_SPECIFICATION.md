# Gesture specification

## Reference observations

Downward swipe dismissed the filter sheet. Tapping Collapse stats changed the recording preview to its compact state. Native navigation, tab changes and scroll views were exercised. Place search raised the keyboard. Continuous pan/pinch, interrupted animations, velocity-dependent sheet snaps and interactive cancellation are not measured.

## NeoTrail choices

Shared Sheet uses Gesture Handler on its grabber/header. Dragging downward by110 points or ending above900 points/second dismisses it; otherwise it springs back. Content scroll is separate from the handle. Those thresholds are implementation choices. A Close button and scrim provide alternative dismissal actions.

Native map gestures use react-native-maps. Full-screen recording and planning avoid tab-bar overlap. Press feedback uses Reanimated and honors Reduced Motion. Physical-device conflict, cancellation and accessibility testing is pending installation.
