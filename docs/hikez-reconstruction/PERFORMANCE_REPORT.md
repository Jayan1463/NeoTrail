> Updated installation status: stable Xcode27.2 built and signed NeoTrail, and the app is now installed/running on the physical iPhone. The older blocker descriptions below are historical. See FINAL_QA_REPORT.md for current verification limits.

# Performance report

## Completed measurements

The production iOS JavaScript bundle was exported successfully before native signing. Final export output is retained in `evidence/neotrail/ios-export.txt`. Bundle compilation is not native runtime profiling.

Static screen analysis measured18 reference images with Pillow/OpenCV. Its results are in `evidence/reference/measurements.json`; versions are in `evidence/analysis-requirements.txt`.

## Implementation choices

Tab screens share one persistent local store. Store writes are serialized and do not publish state before disk persistence succeeds. Failed hydration prevents overwriting the old library. Native polylines preserve segments. Press feedback uses Reanimated. GPS watchers are removed on pause/unmount and recording pauses in the background. Icon imports select Ionicons directly to avoid importing every icon family.

## Unmeasured / risks

No Instruments trace, native FPS, memory, power, launch-time or gesture-latency measurement exists. 60 FPS has not been verified. Large GPX parsing and repeated distance calculations occur on the JavaScript thread and may need a worker/cache/downsampling strategy after profiling. Elevation gain currently sums raw elevations and does not smooth GPS noise. Sheet drag callbacks currently execute on JavaScript and should be profiled before claiming low-latency gestures.

FFmpeg installation failed twice due TLS errors. No system protection was disabled and no conflicting device driver was installed.
