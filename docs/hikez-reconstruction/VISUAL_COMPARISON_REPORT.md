> Updated installation status: stable Xcode27.2 built and signed NeoTrail, and the app is now installed/running on the physical iPhone. The older blocker descriptions below are historical. See FINAL_QA_REPORT.md for current verification limits.

# Visual comparison report

18 reference states are available and their palette/bounds have been measured. Source-level corrections aligned the shared light palette, journal header spacing and empty-state spacing with those measurements.

No NeoTrail screen has been captured on device. `evidence/neotrail/startup-home-screen.png` shows SpringBoard during a failed launch attempt, not NeoTrail. `evidence/reference/startup-foreground-hikez.png` confirms Hikez was still foreground during an earlier startup diagnostic. Neither is implementation acceptance evidence.

Pixel similarity scores, clipping checks and matched screen comparisons have not been performed. Native QA is blocked by provisioning. The independent SVG art, custom icons and theme/material implementation will differ from the reference; compare layout and behavior without extracting proprietary art.
