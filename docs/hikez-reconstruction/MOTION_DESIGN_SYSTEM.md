# Motion design system

## Observed interaction states

- Filters present as a half-height modal sheet and can be swiped downward to dismiss.
- Place search presents a larger sheet and the native keyboard.
- Recording statistics switch between an expanded panel and a compact52-point row.
- Settings push onto a native navigation stack while the floating tab bar remains visible.

These behaviors were observed interactively. No timestamped interaction recording was captured. Duration, easing, trajectories, overshoot, stiffness and damping are unmeasured. Screenshots alone do not establish those properties.

## NeoTrail reconstruction choices

Button press scale0.97, press-in90ms and release140ms via Reanimated. Sheet spring: stiffness250, damping24, mass1. These are chosen values, not recovered Hikez parameters. Sheet presentation uses the native Modal slide animation. Reduced Motion disables press scaling and slide presentation.

FFmpeg installation was attempted twice from the official Homebrew formula. Downloads failed with TLS errors; no certificate checking was weakened. Frame extraction and fitted trajectories remain blocked. Pillow and OpenCV are installed in the project's isolated .venv and were used for static measurements.
