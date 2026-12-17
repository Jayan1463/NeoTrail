# NeoTrail

[![License PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-blue.svg)](#license)

NeoTrail is a hiking journal and route planner for **iOS and Android**. Compare terrain routes by distance, climb, or effort, follow a saved route, and record the hike you actually walked. The app combines a Hikez-inspired journal with TrailGuard’s routing, navigation, and safety services.

[Plan a hike](#plan-a-hike) · [Offline coverage](#offline-coverage) · [Run locally](#run-locally) · [Build for a phone](#build-for-a-phone) · [License](#license)

## Plan a hike

To try terrain routing with the included data, choose two nearby points around **Ooty, Tamil Nadu**. Both points should be inside the bundled region.

1. Open **Start → Plan a route**. Choose **Terrain corridor**, **Trails**, or **Roads**.
2. Tap the map to set your start and destination. You can also search for a place or use your current position as the start.
3. For a terrain corridor, choose your activity and route priority. Turn on **Forest / water layer** to inspect the land cover along the way.
4. Tap **Calculate path**. Compare the alternatives and review the elevation profile.
5. Choose **Save to routes** to keep the plan or **Start navigation** to follow it.

> **A terrain corridor is a modelled path.** Elevation and land-cover data cannot establish public access, current trail conditions, or safe passage. Check local restrictions and conditions before heading out.

| To do this | Open |
| --- | --- |
| Record a walk without planning first | **Start → Just walk** |
| Navigate a saved plan | **Start → Follow a route** |
| Bring in a GPX track | **Start → Import a hike** |
| Review past hikes and statistics | **Journal** or **Map** |
| Manage saved routes | **Routes** |
| Import terrain or adjust slope and cost settings | **Profile → Terrain & offline data** |
| Review trip check-ins and nearby alerts | **Profile → Safety centre** |

## How terrain routing works

NeoTrail runs **A\*** and **Dijkstra** independently on the same terrain grid or trail graph for each objective. It rejects a result if the calculated costs disagree. Several objectives can produce the same path, so the planner flags shared geometry.

| Priority | What it optimizes |
| --- | --- |
| Balanced | A combination of distance and terrain costs |
| Shortest | Distance through permitted cells |
| Easiest | Modelled effort |
| Fastest | Estimated travel time for the selected activity and surface |
| Least climb | Total ascent |
| Gentlest slopes | Steepness along the route |
| Custom | Your configured cost weights |

Maximum slope and exclusions still apply to the shortest path. A forest preference changes routing costs without reopening blocked water or closure areas.

See [terrain routing and validation](docs/TERRAIN_ROUTING_UPDATE.md) and the [dual routing implementation](src/services/routing/dualRouting.ts).

## Offline coverage

The app includes **N11E076** (11–12° N, 76–77° E), with Copernicus surface elevations at roughly 30 m spacing and ESA WorldCover 2021 land-cover classes. The [prepared mobile files](assets/terrain/) are checked in. You can run the app without downloading the full India dataset.

| Available locally | Requires connectivity or additional setup |
| --- | --- |
| Saved hikes, routes, and GPX files on the device | Place search, nearby trail discovery, weather, and remote road routing |
| Terrain calculations within bundled, imported, or previously downloaded coverage | Fetching missing elevation and land-cover data |
| GPS recording with the necessary permissions | New basemap tiles and satellite imagery |

Imported terrain takes priority when it covers both endpoints. Outside saved coverage, enable **Download missing terrain** while online. If a provider cannot supply the required data, the planner reports an error. Offline basemap downloads are not implemented.

For source files and preparation steps, see [regional terrain data](datasets/dem/README.md) and [India DEM collection](datasets/dem/india/README.md).

### Safety and device limits

Background recording needs location permission. Test locked-screen tracking on a physical phone and Bluetooth peer alerts on two compatible devices. The app has no configured satellite messaging or emergency dispatch provider. Check-ins and nearby alerts do not guarantee that anyone receives a distress message.

## Run locally

NeoTrail uses Expo SDK 58, React Native 0.88, TypeScript, and Expo Router. Use a native development build for the map and Bluetooth modules. Expo Go does not include all of the required native code.

Install Node.js 22.13+ within the 22.x line or 24.3+ within the 24.x line, plus npm and Git.

```sh
git clone https://github.com/Jayan1463/NeoTrail.git
cd NeoTrail
npm ci
```

### iPhone simulator on macOS

Install Xcode, an iOS simulator runtime, and CocoaPods. Start a simulated iPhone in Device Hub or Simulator, then run the following from the project root.

```sh
npm run ios -- --device
```

Select the **simulated iPhone** in the device list. The first run builds and installs the native app. For a location-based test within the supplied terrain region, run this in a second terminal with one simulator booted.

```sh
xcrun simctl location booted set 11.4102,76.6950
```

After testing, run `xcrun simctl location booted clear` to clear the simulated location.

### Android emulator

Install Android Studio, the Android SDK, and a compatible JDK. Start a virtual device in Device Manager, then run the Android build.

```sh
npm run android
```

Android uses MapLibre with OpenFreeMap styles for the street map. Satellite and hybrid imagery require a [MapTiler key](https://cloud.maptiler.com/account/keys/). Add it to an untracked `.env.local` file for local development.

```dotenv
EXPO_PUBLIC_MAPTILER_API_KEY=your_public_client_key
```

This value is embedded in the client. Apply provider restrictions and keep private credentials out of the app. iOS uses Apple Maps.

### Everyday development

Once the native app is installed, start Metro with `npm start -- --dev-client` and open NeoTrail on the simulator or emulator. Keep Metro running to see JavaScript and TypeScript edits through Fast Refresh. Rebuild after changing native dependencies or native configuration.

Use `npm run web` for a browser preview. The web map is a placeholder, so use a native build to test the planner.

## Build for a phone

The [EAS configuration](eas.json) defines three build profiles. For signing, device registration, environment variables, and installation checks, follow the [standalone build guide](docs/STANDALONE_BUILDS.md).

| Profile | Output |
| --- | --- |
| `development` | Internal development client for use with Metro |
| `standalone` | Android APK or signed physical-device iOS release for internal distribution |
| `production` | Android App Bundle or iOS store build for later submission |

With EAS access and signing credentials configured, choose one standalone build command.

```sh
npm run build:android
npm run build:ios
npm run build:all
```

Standalone builds include JavaScript and regional terrain assets. They run without Metro or a connected computer. Building a release does not publish it to an app store.

## Project structure

| Path | Contents |
| --- | --- |
| [src/app](src/app/) | Expo Router screens, tabs, and navigation |
| [src/components](src/components/) | Shared controls and platform-specific map renderers |
| [src/services](src/services/) | Routing, terrain imports, GPS recording, GPX, storage, and safety logic |
| [modules/trailguard-ble](modules/trailguard-ble/) | Native Bluetooth module for iOS and Android |
| [datasets/dem](datasets/dem/) | Terrain source data and collection notes |
| [scripts](scripts/) | Data preparation and verification tools |
| [tests](tests/) | Automated tests |

See [TrailGuard integration and known limits](docs/TRAILGUARD_MIGRATION.md) for additional implementation notes.

## Contributing

Keep screens in `src/app/` and reusable components and services outside it. Use `npx expo install <package>` for SDK-compatible dependencies. Before opening a pull request, run all three checks.

```sh
npm run lint
npm run typecheck
npm test
```

Describe the change and the platforms you tested. For visual changes, include screenshots. For routing changes, include a reproducible start, destination, terrain source, and expected result.

## License

Required Notice: Copyright © 2026 Mrithyunjayan M

NeoTrail is source-available. Mrithyunjayan M offers his original NeoTrail software under the [PolyForm Noncommercial License 1.0.0](LICENSE). It permits noncommercial use, modification, and redistribution, including personal study and hobby projects. See the license for permitted organizational uses. For commercial use outside those permissions, obtain a separate license from the rights holder.

When redistributing covered software, include the license text or its URL and pass along the Required Notice above.

### Earlier versions and exceptions

- The [last MIT revision](https://github.com/Jayan1463/NeoTrail/tree/e59d016a7bef77c0a67b256094e25978cafa2d18) remains available under its [original MIT terms](licenses/NeoTrail-MIT.txt), including commercial reuse. This change does not withdraw permissions already granted. Later changes are not covered by that earlier grant.
- [Expo template code](licenses/NeoTrail-MIT.txt) and the [Bluetooth module](modules/trailguard-ble/LICENSE) retain their MIT terms.
- Third-party code, including any separately owned TrailGuard contributions, assets, and data retain their respective terms. See the [OpenFreeMap notices](assets/maps/LICENSE-OpenFreeMap.md) and [terrain sources](datasets/dem/README.md).
