import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadCore } from "./load-core.cjs";
import { regionalMocks } from "./regional-fixture.cjs";
const { loadRegionalTerrain } = loadCore(
  "src/services/dem/regionalTerrain.ts",
  regionalMocks,
);
const { regionalWindow } = loadCore("src/services/dem/regionalWindow.ts");
const { DemService } = loadCore("src/services/dem/demService.ts");
const { OffTrailRoutingEngine } = loadCore(
  "src/services/routing/offTrailRoutingEngine.ts",
);
const { calculateDualProfiles } = loadCore(
  "src/services/routing/dualRouting.ts",
);
const { mergeWorldCoverClasses } = loadCore(
  "src/services/import/worldCover.ts",
);
const meta = JSON.parse(fs.readFileSync("assets/terrain/n11e076.json", "utf8"));
const source = { latitude: 11.41, longitude: 76.75 },
  destination = { latitude: 11.416, longitude: 76.756 };
const request = {
  sourcePoint: source,
  destinationPoint: destination,
  sourceName: "Forest start",
  destinationName: "Forest finish",
  mode: "trekking",
  maximumSlopePercent: 35,
};

test("the supplied regional raster yields seven calculations validated by both real algorithms", async () => {
  const data = await loadRegionalTerrain(source, destination, () => {});
  assert.ok(data);
  assert.equal(data.dem.resolutionMeters, meta.resolutionMeters);
  assert.ok(data.overlays.some((c) => c.landCoverClass === 10));
  const engine = new OffTrailRoutingEngine(
    new DemService(data.dem),
    data.overlays,
  );
  const output = await calculateDualProfiles(
    (profile, algorithm) =>
      engine.calculateProfileRouteAsync({ ...request, profile, algorithm }),
    "balanced",
    () => {},
  );
  assert.equal(output.checks.length, 7);
  assert.equal(output.choices.length, 7);
  assert.ok(output.checks.every((c) => c.matched));
  assert.ok(output.distinctPaths >= 2);
  assert.ok(output.choices[0].forestPercent > 50);
  const shortest = output.choices.find((c) => c.profileType === "shortest"),
    fastest = output.choices.find((c) => c.profileType === "fastest");
  assert.ok(
    output.choices.every(
      (c) => shortest.totalDistanceMeters <= c.totalDistanceMeters + 1e-6,
    ),
  );
  assert.ok(
    output.choices.every(
      (c) => fastest.estimatedDurationMinutes <= c.estimatedDurationMinutes,
    ),
  );
  for (const choice of output.choices) {
    assert.equal(choice.algorithmCheck.matched, true);
    assert.ok(choice.algorithmCheck.aStar.nodesEvaluated > 0);
    assert.ok(choice.algorithmCheck.dijkstra.nodesEvaluated > 0);
    for (const id of choice.segmentIds) {
      const i = Number(id.split("-").at(-1)),
        row = Math.floor(i / data.dem.dimensions.cols),
        col = i % data.dem.dimensions.cols;
      assert.equal(
        data.overlays.find((c) => c.row === row && c.col === col)?.blocked,
        false,
      );
    }
  }
});
test("a flat raster still returns seven honest objectives with shared geometry labelled", async () => {
  const grid = {
    ...meta,
    rows: 5,
    cols: 5,
    bounds: { minLat: 11, maxLat: 11.004, minLon: 76, maxLon: 76.004 },
  };
  const dem = {
    dataset: "Flat test",
    source: "Test only",
    crs: "EPSG:4326",
    bounds: grid.bounds,
    dimensions: { rows: 5, cols: 5 },
    resolutionMeters: 110,
    verticalAccuracyMeters: 0,
    nodataValue: -9999,
    elevations: Array.from({ length: 5 }, () => Array(5).fill(100)),
  };
  const engine = new OffTrailRoutingEngine(new DemService(dem));
  const out = await calculateDualProfiles(
    async (profile, algorithm) =>
      engine.calculateProfileRoute({
        ...request,
        sourcePoint: { latitude: 11.004, longitude: 76 },
        destinationPoint: { latitude: 11, longitude: 76.004 },
        profile,
        algorithm,
      }),
    "balanced",
    () => {},
  );
  assert.equal(out.choices.length, 7);
  assert.equal(out.distinctPaths, 1);
  assert.equal(out.choices.filter((c) => c.samePathAs).length, 6);
});
test("disagreement between algorithms is rejected instead of shown as a verified route", async () => {
  const result = (cost) => ({
    success: true,
    status: "success",
    availableRoutes: [
      {
        profileType: "balanced",
        totalOptimizationCost: cost,
        segmentIds: ["a"],
        profileLabel: "Balanced",
      },
    ],
  });
  await assert.rejects(
    calculateDualProfiles(
      async (_, algorithm) => result(algorithm === "A*" ? 1 : 2),
      "balanced",
      () => {},
    ),
    /disagree/,
  );
});
test("a cancelled calculation stops and regional windows never invent coverage outside the source", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    calculateDualProfiles(
      async () => {
        throw new Error("should not run");
      },
      "balanced",
      () => {},
      controller.signal,
    ),
    /cancelled/,
  );
  assert.equal(
    regionalWindow(meta, { latitude: 11.4, longitude: 77.02 }, destination),
    null,
  );
  const edge = regionalWindow(
    meta,
    { latitude: 11.0003, longitude: 76.0001 },
    { latitude: 11.9999, longitude: 76.9996 },
  );
  assert.ok(edge.rowIndexes.length <= 701);
  assert.ok(edge.colIndexes.length <= 701);
  assert.ok(edge.bounds.minLat >= meta.bounds.minLat);
  assert.ok(edge.bounds.maxLon <= meta.bounds.maxLon);
});
test("WorldCover marks water and unknown data blocked while retaining grass/forest classifications", () => {
  const dem = {
    dataset: "Cover test",
    source: "Test only",
    crs: "EPSG:4326",
    bounds: { minLat: 11, maxLat: 11.001, minLon: 76, maxLon: 76.001 },
    dimensions: { rows: 2, cols: 2 },
    resolutionMeters: 100,
    verticalAccuracyMeters: 0,
    nodataValue: -9999,
    elevations: [
      [100, 100],
      [100, 100],
    ],
  };
  const cells = mergeWorldCoverClasses(dem, [], (lat, lon) =>
    lat > 11.0005 ? (lon < 76.0005 ? 10 : 80) : lon < 76.0005 ? 30 : null,
  );
  assert.equal(cells.length, 4);
  assert.equal(cells[0].landCoverClass, 10);
  assert.equal(cells[1].blocked, true);
  assert.equal(cells[2].landCoverClass, 30);
  assert.equal(cells[3].blocked, true);
});

test("forest preferences alter real terrain costs without unblocking water or changing source classifications", async () => {
  const { applyForestPreference } = loadCore(
    "src/services/import/forestPreference.ts",
  );
  const data = await loadRegionalTerrain(source, destination, () => {});
  const preferred = applyForestPreference(data.overlays, "prefer"),
    avoided = applyForestPreference(data.overlays, "avoid");
  assert.ok(
    preferred
      .filter((c) => c.landCoverClass === 10)
      .every((c) => c.landCoverMultiplier === 1),
  );
  assert.ok(
    avoided
      .filter((c) => c.landCoverClass === 10)
      .every((c) => c.landCoverMultiplier === 5),
  );
  const blocked = { row: 1, col: 1, blocked: true, landCoverClass: 80 };
  assert.deepEqual(applyForestPreference([blocked], "prefer"), [blocked]);
  assert.throws(() => applyForestPreference(undefined, "prefer"), /classified/);
  const make = (overlays) =>
    new OffTrailRoutingEngine(
      new DemService(data.dem),
      overlays,
    ).calculateProfileRoute({
      ...request,
      profile: "balanced",
      algorithm: "A*",
    }).availableRoutes[0];
  const base = make(data.overlays),
    forest = make(preferred),
    avoid = make(avoided);
  assert.ok(forest.totalOptimizationCost < base.totalOptimizationCost);
  assert.ok(avoid.forestPercent < base.forestPercent);
});
test("all travel modes and custom weights affect modeled raster routes", () => {
  const dem = {
    dataset: "Mode test",
    source: "Test only",
    crs: "EPSG:4326",
    bounds: { minLat: 11, maxLat: 11.004, minLon: 76, maxLon: 76.004 },
    dimensions: { rows: 5, cols: 5 },
    resolutionMeters: 110,
    verticalAccuracyMeters: 0,
    nodataValue: -9999,
    elevations: Array.from({ length: 5 }, () => Array(5).fill(100)),
  };
  const engine = new OffTrailRoutingEngine(new DemService(dem));
  const req = {
    ...request,
    sourcePoint: { latitude: 11.004, longitude: 76 },
    destinationPoint: { latitude: 11, longitude: 76.004 },
    profile: "fastest",
    algorithm: "A*",
  };
  const results = ["trekking", "mountainBike", "motorcycle", "jeep"].map(
    (mode) => engine.calculateProfileRoute({ ...req, mode }).availableRoutes[0],
  );
  assert.ok(results.every(Boolean));
  assert.ok(
    results[0].estimatedDurationMinutes > results[2].estimatedDurationMinutes,
  );
  assert.deepEqual(
    results.map((r) => r.mode),
    ["trekking", "mountainBike", "motorcycle", "jeep"],
  );
  const weights = {
    distanceWeight: 1,
    slopeAscentWeight: 0,
    slopeDescentWeight: 0,
    surfaceRoughnessWeight: 0,
    vehicleTrackGradeWeight: 0,
  };
  const a = engine.calculateProfileRoute({
      ...req,
      profile: "custom",
      customWeights: weights,
    }).availableRoutes[0],
    b = engine.calculateProfileRoute({
      ...req,
      profile: "custom",
      customWeights: { ...weights, distanceWeight: 2 },
    }).availableRoutes[0];
  assert.ok(
    Math.abs(b.totalOptimizationCost - a.totalOptimizationCost * 2) < 1e-6,
  );
});

test("download mosaics use real Copernicus/WorldCover addresses and preserve endpoint coverage", () => {
  const { copernicusTileUrl, worldCoverTileUrl, corridorHeader } = loadCore(
    "src/services/dem/remoteRasterTerrain.ts",
  );
  assert.ok(
    copernicusTileUrl(11, 77).endsWith(
      "Copernicus_DSM_COG_10_N11_00_E077_00_DEM/Copernicus_DSM_COG_10_N11_00_E077_00_DEM.tif",
    ),
  );
  assert.ok(
    worldCoverTileUrl(9, 75).endsWith(
      "ESA_WorldCover_10m_2021_v200_N09E075_Map.tif",
    ),
  );
  const header = corridorHeader(
    { latitude: 11.02, longitude: 77.01 },
    { latitude: 11.026, longitude: 77.016 },
  );
  assert.ok(header.resolutionMeters < 32);
  assert.ok(header.bounds.minLat < 11.02);
  assert.ok(header.bounds.maxLon > 77.016);
  assert.throws(
    () =>
      corridorHeader(
        { latitude: 11, longitude: 179.99 },
        { latitude: 11, longitude: -179.99 },
      ),
    /date line/,
  );
  const edge = regionalWindow(
    meta,
    { latitude: meta.bounds.maxLat, longitude: meta.bounds.minLon },
    { latitude: meta.bounds.minLat, longitude: meta.bounds.maxLon },
  );
  assert.equal(edge.bounds.maxLat, meta.bounds.maxLat);
  assert.equal(edge.bounds.minLat, meta.bounds.minLat);
  assert.equal(edge.bounds.maxLon, meta.bounds.maxLon);
  assert.ok(edge.rowIndexes.length <= 700);
  assert.ok(edge.colIndexes.length <= 700);
});
