> Current terrain behavior: [Automatic dual-algorithm update](TERRAIN_ROUTING_UPDATE.md) supersedes the algorithm-selection and coarse-download descriptions below.

# TrailGuard capabilities in NeoTrail

Updated 13 December 2026. NeoTrail retains its five-tab journal/map/start/routes/profile layout. The previous TrailGuard checkout was read only; its routing, GIS, import, navigation and safety implementations were ported into this project.

| Capability | NeoTrail entry point | Implementation |
| --- | --- | --- |
| DEM least-cost routes | Start → Plan a route → Terrain corridor | Eight-neighbor raster A* or Dijkstra, slope/NoData/closure exclusions, diagonal corner protection, weighted distance/climb/descent/roughness, fastest/minimum-ascent/minimum-steepness/custom objectives |
| Algorithm comparison | Planner route result | Both algorithms run against the same selected DEM request; primary node/time statistics and reference statistics are displayed |
| Trail network routing | Planner → Trails | Imported or downloaded OSM graph, mode/access restrictions, directed segment snapping, terrain costs and alternative profiles; selected A* or Dijkstra |
| Worldwide road/foot/bike routing | Planner → Roads | Separate FOSSGIS OSRM profile endpoints; network required |
| Place search and location | Planner search/current-location control | Photon/Nominatim place lookup and Expo foreground location |
| Regional elevation | Planner terrain download | Bounded OpenTopoData elevation grid saved locally; automatic download up to 50 km, maximum grid side 25 (coarse corridor model) |
| Offline terrain routing | Planner download switch Off | Saved DEM/trail data used entirely on device. Missing coverage produces an error; no straight-line substitute |
| Raster and vector imports | Profile → Terrain & offline data | WGS84 JSON/GeoTIFF DEM, terrain-cost package, WorldCover GeoTIFF, GPX/GeoJSON trail networks; grid validation and persistent workspace |
| Terrain settings | Terrain & offline data | Maximum grade 5–80%, custom terrain weights 0–10 |
| Nearby discovery | Map trail control / Profile → Explore nearby | Overpass OSM paths and tracks with save-to-library flow |
| Route following | Planner Save & follow / Library detail Follow this path | Planned path stays visible while GPS track is drawn separately; turn instructions, remaining distance, ETA, sustained off-route detection, explicit rerouting |
| GPS recording | Start → Just walk / Follow path | Foreground fallback or background location task, pause/resume, persisted recovery, segmented tracks, timestamp/accuracy filtering |
| Journal and route management | Journal / Routes / Detail edit | Local search/sort/filter, GPX import/export, notes, rating, rename and confirmed local deletion |
| Terrain detail | Saved route detail | Elevation profile, gain/loss, difficulty, maximum slope, instructions and data warnings |
| Safety monitoring | Follow a path → Enable trip safety checks | Expected arrival and stationary checks, interactive notification sequence, planned rests, acknowledgement and nearby BLE escalation |
| Bluetooth nearby relay | Profile → Safety centre | Ported iOS/Android Expo native module; scan, receive and broadcast participating peer alerts; permissions and supported hardware required |
| Control centre | Safety centre → Trekking control centre | Trip status, sourced Open-Meteo modeled weather and imported regional closures/ranger warnings, observation timestamps and stale/unavailable states |
| Satellite interface | Safety operations core | Provider contracts preserved. No real satellite provider is configured; UI reports unavailable |

## Limits preserved explicitly

- Algorithmically generated DEM corridors are unverified terrain, not guaranteed walkable trails. Endpoint access to snapped cell centers is unverified. Missing land-cover/hazard data is disclosed.
- DEM cells describe sampled terrain; coarse regional downloads cannot detect cliffs, streams, legal access or current hazards. Imported higher-resolution regional data is preferable for detailed planning.
- Raster search stops with a crop/shorter-route error when its device work budget is exceeded. Imported DEMs are capped at one million cells.
- Offline base map tile downloads, battery/connectivity telemetry and managed emergency contacts were future features in TrailGuard and remain labelled as future capabilities. Offline route geometry and imported terrain are available; Apple base map tiles still depend on network/cache.
- No satellite delivery, emergency-service dispatch, cloud community or remote ranger feed is claimed. Bluetooth alerts only reach participating nearby peers. Regional reports are user imports with provenance checks.
- Multi-segment GPX gaps are preserved and do not receive invented connecting navigation legs.
- Background recording depends on Always location permission and OS execution policy. Force-quitting may interrupt it. The foreground fallback pauses when leaving the app.

## Validation

- `npm test`: 21 passing tests covering GPX/recording state, background recording service with mocked OS APIs, A*/Dijkstra agreement on all DEM objectives, obstacles, slope/NoData exclusions, invalid imports/costs, route guidance and sourced-feed freshness.
- `npm run typecheck` and `npm run lint`: passed after migration.
- Native Debug build: succeeded, installed on the USB-connected iPhone. Notifications, TaskManager and the BLE module are present in the generated Pod lockfile.
- Device flow observed: real bundled Copernicus DEM endpoints → Calculate → 1.19 km balanced corridor / 0.60 km shortest alternative → Save & follow → 1.19 km remaining, next terrain instruction and ETA. The saved route persists alongside the pre-existing Waypoint route.
- Device evidence: `hikez-reconstruction/evidence/neotrail/dem-route-calculated.png`. `planner-routing-v2.png` captured the journal after a reload, not the planner; do not use it as planner evidence.
- Full outdoor GPS walking, extended lock-screen recording, peer-to-peer Bluetooth delivery, remote elevation downloads on the phone, GeoTIFF picker imports and provider outages still require separate physical/environment testing. Unit tests do not prove those device integrations.

Live service check: OpenTopoData returned a complete 625-sample SRTM30M grid at approximately 34 m spacing for a public test corridor. This did not change the phone’s saved terrain workspace.

On-device recording check: GPS produced a real position and altitude; start, pause and resume states were observed. Background location permission was granted and the native background task started.

During cleanup testing, an inherited native Bluetooth restoration callback defect caused a crash on first module access. NeoTrail now implements both required CoreBluetooth restoration delegates, retains connected peripherals, and avoids initializing Bluetooth when ending a recording without an active safety session. The native app is rebuilt for this correction.

Post-fix iPhone regression: Bluetooth permission was granted; listening started and stopped successfully. The control centre loaded current modeled weather with provenance and explicitly unavailable closure/ranger/satellite feeds. Start → record → discard returned to the preceding app screen without crashing. A brief Home-screen test preserved the recording phase and elapsed time. The temporary GPS recording was discarded; existing journal entries and saved routes were retained. Runtime error queries after these checks were empty (startup capture remains marked unverified by Ceraph).
