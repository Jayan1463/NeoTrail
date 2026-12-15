# Independent Android and iPhone builds

NeoTrail's `standalone` EAS profile builds a release Android APK and a signed, physical-device iPhone IPA. JavaScript, icons and prepared Copernicus/WorldCover assets are embedded in the app. These builds run without Expo Go, Metro or a connected computer. Local signed releases have been installed on the connected phones; cloud iOS distribution still requires suitable distribution credentials.

Project: https://expo.dev/accounts/jayan-1463/projects/neotrail

## Android setup

1. Android uses MapLibre Native with bundled OpenFreeMap styles and public OpenStreetMap-based tiles. The street map requires no Google account or map key.
2. For high-resolution Satellite and Hybrid, obtain a MapTiler API key at https://cloud.maptiler.com/account/keys/ . Set `EXPO_PUBLIC_MAPTILER_API_KEY` in the linked Expo project's **preview** environment with **Sensitive** visibility. Set it in **production** for store builds too. Expo embeds this public client credential in the app; use the provider's supported mobile restrictions. Never commit the value to source control.
3. Run `npm run build:android`, let EAS use the configured signing key, then install the resulting APK on the Android phone. Update installs must use the same signing key to preserve app data.

`TrailMap.android.tsx` contains the Android renderer. The iPhone renderer continues to use Apple Maps. The Google Maps credential is no longer needed by Android's map renderer. Street maps remain available if the MapTiler key is absent; imagery mode then explicitly reports that imagery is not configured.

Keep the Room constructor ProGuard rule in the `expo-build-properties` plugin. The original optimized APK removed `WorkDatabase_Impl`'s constructor and crashed in `WorkManagerInitializer` before React Native could start. The fixed APK retains the constructor, and startup was confirmed on the connected RMX3741 phone. Do not disable optimization or background safety services to work around this issue.

## iPhone setup

1. Check membership at https://developer.apple.com/account/. EAS ad hoc distribution requires an active paid Apple Developer Program membership; a free Personal Team is insufficient for this distribution path.
2. Register the intended iPhone with `npx --yes eas-cli@latest device:create` and open its registration link on that iPhone.
3. Run `npm run build:ios`. Complete Apple authentication yourself when prompted; EAS can manage the distribution certificate and ad hoc provisioning profile.
4. Install using the completed build's link on the registered iPhone. Only devices included in the provisioning profile can install it. Provisioning expires and must be renewed.

The `production` profile produces store builds (Android AAB / iOS store archive) for later store submission. It does not publish automatically. The `development` profile is for development sessions and is separate from the independent release builds.

## Verification before delivery

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npx --yes expo-doctor`. `npx expo export --platform all` verifies production bundling but does not produce a signed APK/IPA or prove native runtime behavior.

After each signed build is installed, close the development server, disconnect the computer and cold launch the app. Verify map display, permission prompts, saving/reopening routes, GPS recording and recovery, local terrain routing, and imports. Bluetooth needs two compatible physical devices; background GPS needs outdoor and locked-screen tests.

## What still needs internet or a provider

Saved hikes/routes, imported terrain and the supplied regional terrain calculation are local. Base maps/satellite imagery need network/cache; offline tile downloads are not implemented. Place search, remote road routes, trail discovery, weather and new regional terrain downloads need their public services. No satellite messaging provider or emergency-service dispatch is configured. A standalone build does not add those services.

References: [EAS internal distribution](https://docs.expo.dev/build/internal-distribution/), [Android APK builds](https://docs.expo.dev/build-reference/apk/), [MapLibre Expo setup](https://maplibre.org/maplibre-react-native/docs/setup/expo/), [OpenFreeMap](https://openfreemap.org/quick_start/), [MapTiler maps](https://docs.maptiler.com/cloud/api/maps/).
