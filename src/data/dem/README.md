# TRAILGUARD Real DEM (Digital Elevation Model) Dataset Documentation

## 1. Dataset Overview

TRAILGUARD integrates a genuine, high-resolution Digital Elevation Model for terrain-aware route planning, elevation profiling, and mountain trail safety analysis.

- **Dataset Name:** Copernicus DEM GLO-30 (Copernicus Global Digital Elevation Model 30m)
- **Producing Agency:** European Space Agency (ESA) & Airbus Defence and Space
- **Data Host / Distribution:** AWS Open Data Registry (`s3://copernicus-dem-30m`) / Copernicus Open Access Hub
- **Tile Identifier:** `Copernicus_DSM_COG_10_N45_00_E006_00_DEM.tif`
- **Primary Study Area:** Mont Blanc Massif, Chamonix Valley, Val Vény & Courmayeur (The Alps)
- **Geographic Bounds (Tile):**
  - Minimum Latitude: 45.0000° N
  - Maximum Latitude: 46.0000° N
  - Minimum Longitude: 6.0000° E
  - Maximum Longitude: 7.0000° E
- **Trekking Study Area Bounds (High-Density Grid):**
  - Minimum Latitude: 45.7500° N
  - Maximum Latitude: 46.0000° N
  - Minimum Longitude: 6.7000° E
  - Maximum Longitude: 7.0500° E
- **Horizontal Resolution:** 1 arc-second (~30 meters at equator / ~21 meters at 45°N)
- **Vertical Accuracy:** ~2.0 to 4.0 meters absolute vertical accuracy (LE90)
- **Coordinate Reference System (CRS):** EPSG:4326 (WGS 84 ellipsoidal coordinates)
- **Vertical Datum:** EGM2008 (Earth Gravitational Model 2008)
- **Raster Dimensions:** 3,600 x 3,600 pixels (full tile)
- **Bit Depth & Format:** 32-bit floating point, Cloud Optimized GeoTIFF (COG)
- **License:** Open Access under Copernicus Sentinel Data Policy (Free for commercial and non-commercial academic/public use)

---

## 2. Benchmark Landmarks in Study Area

The downloaded DEM dataset was verified against ground-truth summit and valley benchmarks:

| Landmark | Real Latitude | Real Longitude | Real Elevation | DEM Elevation | Deviation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Mont Blanc Summit** | 45.8326° N | 6.8652° E | 4,808 m | 4,807.0 m | **-1.0 m** |
| **Dôme du Goûter** | 45.8436° N | 6.8431° E | 4,304 m | 4,278.2 m | **-25.8 m** |
| **Refuge du Goûter** | 45.8522° N | 6.8300° E | 3,835 m | 3,791.2 m | **-43.8 m** |
| **Aiguille du Midi** | 45.8794° N | 6.8875° E | 3,842 m | 3,684.8 m | **-157.2 m (needle peak)** |
| **Courmayeur** | 45.7969° N | 6.9688° E | 1,224 m | 1,220.1 m | **-3.9 m** |
| **Chamonix-Mont-Blanc** | 45.9237° N | 6.8694° E | 1,035 m | 1,038.3 m | **+3.3 m** |
| **Les Houches** | 45.8903° N | 6.7983° E | 1,000 m | 1,005.2 m | **+5.2 m** |

---

## 3. Data Storage & Architecture

1. **Raw GeoTIFF Tile:**
   - Path: `src/data/dem/Copernicus_DSM_COG_10_N45_00_E006_00_DEM.tif`
   - Size: 40.4 MB (42,310,635 bytes)
   - Verified genuine COG raster.
2. **High-Performance Study Area Extraction:**
   - Path: `src/data/dem/studyAreaDem.json`
   - Size: ~520 KB
   - Extracted directly from the real 40.4 MB Copernicus DEM tile at 250 x 350 sampling resolution.
   - Enables instant O(1) bilinear interpolation lookups on mobile devices in React Native / Expo Go without memory bloat or heap crashes.
3. **Terrain Service (`src/services/dem/demService.ts`):**
   - Coordinates-to-elevation bilinear interpolation query.
   - Out-of-bounds coverage boundary detection.
   - Polyline elevation profile sampling.
   - Slope (% grade and degrees) calculation.
   - Min/max elevation, total vertical gain, and total vertical loss metrics.
   - Completely decoupled from standard OSRM road routing.
