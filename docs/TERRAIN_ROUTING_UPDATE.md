# Automatic dual-algorithm terrain planning

Updated 13 December 2026.

The planner no longer offers an algorithm selector. Every terrain objective runs A* and Dijkstra against the same grid or trail graph, mode, costs, slope limit and exclusions. Costs must agree before a route is accepted. The app offers balanced, shortest, easiest, fastest, least-climb, gentlest-slope and custom results. Identical geometry is labelled as a shared path instead of being presented as a different corridor.

## Data actually used

The supplied `datasets/dem/Copernicus_DSM_COG_10_N11_00_E076_00_DEM.tif` is preserved unchanged. Its 3,600 × 3,600 WGS84 samples cover 11.0002778–12°N and 76–76.9997222°E, at approximately 30.92 m spacing. Elevations range from 2.5 to 2,632.65 m. The mobile elevation encoding adds no more than 0.25 m quantization error; it does not improve the source's physical accuracy.

The prepared land-cover grid contains 8,802,623 forest samples and 100,904 permanent-water samples, drawn from matching ESA WorldCover 2021 v200. Water and unknown classes are blocked for DEM corridors. Forest preference changes soft surface resistance; it never unblocks closures/water. The full-resolution map overlay uses the same prepared classes, with map/satellite/hybrid controls.

Within supplied coverage the app reads a bounded regional window from packed on-device files, avoiding whole-TIFF parsing on every calculation. Prepared files are copied to persistent app storage for offline reuse. Coarser sampling is disclosed for larger extents. User-imported terrain retains priority when it covers the requested endpoints.

Outside saved coverage, with downloads enabled, the planner reads regional windows from public Copernicus GLO-30 and ESA WorldCover COG tiles, stitches the requested area, and persists the result. There is no longer an automatic coarse 25 × 25 elevation grid in the planner. Tile coverage/provider failures remain errors; no straight-line fallback is drawn.

## Route objective semantics

- Shortest minimizes geometric distance through allowed cells. Blocked cells and maximum slopes still apply; soft forest/hazard avoidance is not its objective.
- Fastest minimizes modeled time including land-cover resistance and mode speed. Estimates remain models.
- Balanced/easiest/custom use their terrain weights; least climb and gentlest slopes optimize their stated elevation objectives.
- Both algorithms independently execute each objective. Their result costs, statistics and agreement are saved with the route. Rerouting uses the same dual pipeline and preserves a saved forest preference.
- Shared path labels do not imply identical costs across different objectives.
- Terrain work yields between search batches, supports cancellation, and has bounded memory/search limits.

## Validation performed

`npm test`: 29 passing tests. `npm run lint` and `npm run typecheck`: passed.

Tests execute the prepared supplied raster, all seven objectives and both algorithms; validate cost agreement, shortest/fastest semantics, real forest preference changes, all transport modes, custom weights, water/NoData barriers, imports, cancellation, coverage edges and shared-path labels. A regression also rejects disagreeing algorithms.

On the USB-connected iPhone:

- No A*/Dijkstra picker is present.
- The supplied forest-area endpoints `(11.410, 76.750)` → `(11.416, 76.756)` produced seven terrain calculations and five distinct paths.
- With Prefer forest, the balanced result was 1.09 km, 24 minutes modeled time, +62 m, 71% forest-classified cells. Shortest was 1.06 km, 25 minutes, +69 m, 72% forest cells. All were checked by both algorithms.
- Satellite viewing and alternate selection were exercised; selecting Shortest changed the rendered corridor and selection state.
- Recalculation with terrain downloads switched Off succeeded using local prepared files. This checks offline terrain computation, not offline satellite imagery.
- No runtime errors were reported after the checked flow; Ceraph still labels its startup error capture unverified.

Live source execution outside the supplied tile, near `(11.020, 77.010)` → `(11.026, 77.016)`, returned a 75 × 76 Copernicus grid with 5,700 valid elevations at approximately 31 m spacing, plus corresponding ESA land-cover classes. This source check was executed on the Mac; an additional outdoor/device-network test is still needed for every provider/environment combination.

Current evidence: [forest-objectives-verified.png](hikez-reconstruction/evidence/neotrail/forest-objectives-verified.png). The earlier `forest-dual-algorithms.png` predates the shortest/time semantics correction and should not be used for current result values.

## Accuracy limits

Copernicus is a digital **surface** model and can include canopy and structures. ESA cover is a 2021 classification, not live conditions. A route across a forest cell is an algorithmic corridor, not proof of a surveyed, legally accessible or walkable trail. Mapped-trail routing uses OSM/imported paths; missing or restricted paths are not invented. Sub-grid cliffs, fences, streams, seasonal conditions and access permissions cannot be guaranteed by these sources. No claim of perfect terrain routing is made.

See [dataset provenance and preparation](../datasets/dem/README.md), [Copernicus public dataset](https://registry.opendata.aws/copernicus-dem/), and [ESA WorldCover data/attribution](https://esa-worldcover.org/en/data-access).
