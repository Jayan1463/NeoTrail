# Android map styles

The bundled light and dark styles were retrieved from OpenFreeMap's public `liberty` and `dark` endpoints. Their tile, sprite and font URLs remain on OpenFreeMap. The map keeps the native attribution control enabled for OpenMapTiles/OpenStreetMap and imagery attribution.

Sources: https://openfreemap.org/quick_start/ and https://github.com/hyperknot/openfreemap-styles

Android uses MapLibre Native. Street maps require no API key. High-resolution Satellite and Hybrid use MapTiler's style endpoints with `EXPO_PUBLIC_MAPTILER_API_KEY` supplied by the build environment. The key is a public client credential embedded in the APK; restrict its allowed map services/application as supported by the provider.

Map tiles and imagery still require internet or an existing native cache. Bundled route/terrain data remain available offline; this change does not implement area-download UI.
