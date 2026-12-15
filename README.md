# NeoTrail

An independent hiking app with a Hikez-inspired journal layout and TrailGuard's terrain routing, navigation and safety services.

Plan a path with A* and Dijkstra running automatically over the same DEM, choose trail/road routing or import regional data, then save and follow the calculated path while recording your hike. The app includes terrain alternatives and settings, GPX import/export, elevation profiles, nearby trail discovery, local route editing, trip check-ins, rest stops, Bluetooth peer alerts and a sourced operations centre.

Use **Start → Plan a route** for routing. Use **Profile → Terrain & offline data** for DEM/trail imports and slope/cost settings. Use **Profile → Safety centre** for monitoring and nearby alerts.

```sh
npm install
npm test
npm run typecheck
npm run lint
```

For an independently installed Android APK or iPhone app, see [Standalone builds](docs/STANDALONE_BUILDS.md). The `standalone` build profile embeds JavaScript and assets and does not need Expo Go or Metro. Signing and map credentials must be configured before producing installable files. Use Ceraph's managed startup for development-device QA; native behavior is configured through Expo app config and local modules.

[Current terrain routing and validation](docs/TERRAIN_ROUTING_UPDATE.md) · [Capabilities, validation and limits](docs/TRAILGUARD_MIGRATION.md) · [Reference audit](docs/hikez-reconstruction/REFERENCE_APP_AUDIT.md)

DEM corridors are modeled terrain, not verified trails. Imported terrain can route offline; base map downloads and satellite communications need further implementation/providers. Background tracking requires the appropriate location permission.
