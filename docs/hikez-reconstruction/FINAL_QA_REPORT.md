> 13 December 2026 routing migration: see [the current migration and validation report](../TRAILGUARD_MIGRATION.md). The foreground-only/manual-waypoint limitations below describe the earlier reconstruction checkpoint.

# QA checkpoint — installed development build

## Build and installation verified

On 2026-12-13, NeoTrail compiled and signed successfully with stable Xcode27.2. The older Xcode27 beta had shown TLS and PIF-transfer errors. Stable Xcode displayed a valid managed provisioning profile. Project-local .env.local selects /Applications/Xcode.app/Contents/Developer for local Expo native build commands; the system-wide developer directory was not changed.

The next installation failure was the iPhone's three-app limit for free development profiles. With explicit user approval, the extra dev.iosdevicemcp.driver.xctrunner automation helper was uninstalled. TrailGuard and WebDriverAgentRunner were retained. Apple's devicectl installed com.mrithyunjayanm.neotrail successfully. Managed app activation confirmed the in-app connection, and physical USB screenshots/accessibility data show the running NeoTrail interface.

## Device evidence and corrections

- first-installed-launch.png: running NeoTrail library, before the tab layout fix.
- journal-dark.png: journal and corrected vertical icon/label tab layout. The associated JSON is an authentication diagnostic because live style inspection requires Ceraph sign-in; it is not an AX snapshot.
- start-dark.json/png: Start cards in dark mode, before the low-contrast description fix.
- profile-dark.json/png: profile navigation captured during the inspection pass.
- settings-dark.json/png: a failed Settings tap while the profile header was off-screen; screenshot shows the scrolled profile, not Settings. Do not count this as a passed Settings test.
- map-dark.json/png: transition capture; AX still shows Start. Do not count it as a passed map test.

Source corrections: tab triggers explicitly use column layout; inverted Start-card descriptions use the theme's opposite color; shared round controls have distinct test IDs. The tab layout was confirmed in journal-dark.png. The description fix was not separately recaptured before the user began interacting with the app.

## Executed checks

9 domain tests passed. TypeScript and lint pass after the device-driven source fixes. Production iOS JavaScript export and a complete native Debug build succeeded. Native compiler output included two build-phase warnings, with zero build errors.

## Remaining limitations

This is a working, partial reconstruction. Full reference coverage, motion recordings/fitting, native performance profiling, GPX picker/share workflows, complete map and recording regression, accessibility, and full light/dark comparison remain open. Background recording, trail routing, offline tile packs, photos, summit cards and community services remain unfinished.

User activity resumed during the device pass; agent-driven taps were stopped to avoid interfering with their own testing or changing their data. No user-created route or hike was deleted.

Ceraph's managed startup still reports runtime_keep_awake_unconfirmed, although activation confirms channel contact and ordinary USB snapshots/actions work. Live styling inspection requests authentication. No sign-in or entitlement bypass was attempted.

Development provisioning is temporary; the embedded profile expires 2026-12-20. This build is not an App Store or TestFlight distribution.
