import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";
const { DemService } = loadCore("src/services/dem/demService.ts");
const { OffTrailRoutingEngine } = loadCore(
  "src/services/routing/offTrailRoutingEngine.ts",
);
const { validateDem, validateTerrainCostSurfacePackage, importTrailText } =
  loadCore("src/services/import/dataImport.ts");
const { initializeNavigationSession, processLocationUpdate } = loadCore(
  "src/services/navigation/navigationEngine.ts",
);
const { createTripSafetySession, evaluateSafetyLocation } = loadCore(
  "src/services/safety/safetyEngine.ts",
);
const { assessRecord } = loadCore(
  "src/features/safety-operations/operations.ts",
);
const dataset = (
  elevations = Array.from({ length: 9 }, () => Array(9).fill(100)),
) => ({
  dataset: "Test raster",
  source: "Test only",
  crs: "EPSG:4326",
  dimensions: { rows: elevations.length, cols: elevations[0].length },
  bounds: { minLat: 12, maxLat: 12.008, minLon: 77, maxLon: 77.008 },
  resolutionMeters: 110,
  verticalAccuracyMeters: 1,
  nodataValue: -9999,
  elevations,
});
const request = {
  sourcePoint: { latitude: 12.007, longitude: 77.001 },
  destinationPoint: { latitude: 12.001, longitude: 77.007 },
  sourceName: "Start",
  destinationName: "End",
  mode: "trekking",
  profile: "balanced",
  maximumSlopePercent: 35,
};

test("A* and Dijkstra agree for every supported DEM objective around an obstacle", () => {
  const dem = new DemService(dataset());
  const overlay = [2, 3, 4, 5, 6].map((row) => ({
    row,
    col: 4,
    blocked: true,
  }));
  const engine = new OffTrailRoutingEngine(dem, overlay);
  for (const profile of [
    "shortest",
    "balanced",
    "fastest",
    "easiest",
    "minimumAscent",
    "minimumSteepness",
    "custom",
  ]) {
    const customWeights = {
      distanceWeight: 1,
      slopeAscentWeight: 2,
      slopeDescentWeight: 1,
      surfaceRoughnessWeight: 2,
      vehicleTrackGradeWeight: 1,
    };
    const a = engine.calculateRoute({
        ...request,
        profile,
        algorithm: "A*",
        customWeights,
      }),
      d = engine.calculateRoute({
        ...request,
        profile,
        algorithm: "Dijkstra",
        customWeights,
      });
    assert.equal(a.success, true, profile);
    assert.equal(d.success, true, profile);
    assert.ok(
      Math.abs(
        a.availableRoutes[0].totalOptimizationCost -
          d.availableRoutes[0].totalOptimizationCost,
      ) < 1e-6,
      profile,
    );
    for (const id of a.availableRoutes[0].segmentIds)
      assert.ok(
        !overlay.some((o) => id === `terrain-cell-${o.row * 9 + o.col}`),
      );
    assert.ok(a.searchStatistics.nodesEvaluated > 0);
    assert.ok(d.searchStatistics.nodesEvaluated > 0);
  }
});
test("terrain slope limits, NoData barriers and missing coverage fail without straight-line fallback", () => {
  const elevations = dataset().elevations;
  elevations[4].fill(-9999);
  const engine = new OffTrailRoutingEngine(new DemService(dataset(elevations)));
  assert.equal(engine.calculateRoute(request).status, "no_route");
  assert.equal(
    engine.calculateRoute({
      ...request,
      sourcePoint: { latitude: 0, longitude: 0 },
    }).status,
    "out_of_bounds",
  );
  const cliffs = dataset().elevations;
  cliffs[4].fill(3000);
  assert.equal(
    new OffTrailRoutingEngine(new DemService(dataset(cliffs))).calculateRoute(
      request,
    ).status,
    "no_route",
  );
});
test("DEM paths keep their validated cell centers instead of adding uncosted endpoint connectors", () => {
  const dem = new DemService(dataset());
  const result = new OffTrailRoutingEngine(dem).calculateRoute({
    ...request,
    sourcePoint: { latitude: 12.0072, longitude: 77.0012 },
  });
  const choice = result.availableRoutes[0];
  assert.deepEqual(choice.routeCoordinates[0], [
    choice.snappedSourcePoint.latitude,
    choice.snappedSourcePoint.longitude,
  ]);
  assert.ok(choice.warnings.some((w) => w.includes("cell centers")));
});
test("DEM import rejects corrupt grids, invalid overlays and unusable costs", () => {
  assert.throws(() => validateDem({ ...dataset(), crs: "EPSG:3857" }));
  assert.throws(() => validateDem({ ...dataset(), elevations: [[NaN]] }));
  assert.throws(() =>
    validateTerrainCostSurfacePackage({
      version: 1,
      dem: dataset(),
      overlays: [{ row: 0, col: 0, landCoverMultiplier: 0 }],
    }),
  );
  assert.throws(
    () =>
      new OffTrailRoutingEngine(new DemService(dataset()), [
        { row: 0, col: 0, hazardPenalty: NaN },
      ]),
  );
  assert.equal(
    new OffTrailRoutingEngine(new DemService(dataset())).calculateRoute({
      ...request,
      customWeights: { distanceWeight: NaN },
    }).status,
    "validation_error",
  );
});
test("trail import preserves access restrictions and disconnected segments", () => {
  const text = JSON.stringify({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { access: "private" },
        geometry: {
          type: "LineString",
          coordinates: [
            [77, 12],
            [77.001, 12.001],
          ],
        },
      },
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: [
            [77.006, 12.006],
            [77.007, 12.007],
          ],
        },
      },
    ],
  });
  const imported = importTrailText(text, "geojson", new DemService(dataset()));
  assert.equal(imported.segments.length, 2);
  assert.equal(imported.nodes.length, 4);
  assert.equal(imported.segments[0].access.trekking, false);
});
test("navigation reports distance to the path and requires consecutive fixes before an off-route alert", () => {
  const route = {
    success: true,
    status: "success",
    routeCoordinates: [
      [12, 77],
      [12.01, 77],
    ],
    totalDistanceMeters: 1112,
    totalDistanceKm: 1.112,
    estimatedDurationMinutes: 20,
    steps: [
      {
        index: 1,
        instruction: "Head north",
        location: { latitude: 12.01, longitude: 77 },
        distanceMeters: 1112,
        durationSeconds: 1200,
        maneuverType: "depart",
        name: "Test",
      },
    ],
  };
  let session = initializeNavigationSession(route);
  session = processLocationUpdate(
    session,
    { latitude: 12.001, longitude: 77 },
    route,
    0,
    1,
    5,
  );
  assert.equal(session.isOffRoute, false);
  assert.ok(session.remainingDistanceMeters < 1112);
  session = processLocationUpdate(
    session,
    { latitude: 12.002, longitude: 77.003 },
    route,
    0,
    1,
    5,
  );
  assert.equal(session.isOffRoute, false);
  session = processLocationUpdate(
    session,
    { latitude: 12.003, longitude: 77.003 },
    route,
    0,
    1,
    5,
  );
  assert.equal(session.isOffRoute, true);
});
test("safety monitoring completes arrival and does not call an older sourced feed current", () => {
  const now = Date.now(),
    location = { latitude: 12, longitude: 77, timestamp: now };
  const trip = createTripSafetySession({
    destination: location,
    destinationName: "End",
    initialLocation: location,
    estimatedDurationMinutes: 10,
    now,
  });
  assert.equal(evaluateSafetyLocation(trip, location).reachedDestination, true);
  assert.equal(
    assessRecord(
      {
        source: "Ranger",
        observedAt: new Date(now - 7200000).toISOString(),
        retrievedAt: new Date(now).toISOString(),
        value: [],
      },
      3600000,
      now,
    ).availability,
    "stale",
  );
});

test('A* and Dijkstra retain matching costs on terrain with climb and roughness tradeoffs', () => {
  const elevations = Array.from({length:9}, (_,r) => Array.from({length:9}, (_,c) => 100 + ((r*19+c*13)%23)));
  const dem = new DemService(dataset(elevations));
  const engine = new OffTrailRoutingEngine(dem, [{row:3,col:4,landCoverMultiplier:5,hazardPenalty:300,confidence:0.7},{row:4,col:5,landCoverMultiplier:3}]);
  for (const profile of ['shortest','balanced','easiest','fastest','minimumAscent','minimumSteepness']) {
    const a=engine.calculateRoute({...request,profile,algorithm:'A*'}),d=engine.calculateRoute({...request,profile,algorithm:'Dijkstra'});
    assert.equal(a.success,true,profile);assert.equal(d.success,true,profile);
    assert.ok(Math.abs(a.availableRoutes[0].totalOptimizationCost-d.availableRoutes[0].totalOptimizationCost)<1e-6,profile);
  }
});
test('trail-network planning honors the selected algorithm with connected geometry', () => {
  const { TerrainRoutingEngine } = loadCore('src/services/routing/terrainRoutingEngine.ts');
  const dem=new DemService(dataset());
  const text=JSON.stringify({type:'LineString',coordinates:[[77.001,12.007],[77.002,12.006],[77.003,12.005],[77.004,12.004],[77.005,12.003],[77.006,12.002],[77.007,12.001]]});
  const network=importTrailText(text,'geojson',dem);
  const engine=new TerrainRoutingEngine(network,dem);
  const a=engine.calculateMultiChoiceRoutes({sourcePoint:request.sourcePoint,destinationPoint:request.destinationPoint,mode:'trekking',profile:'balanced',algorithm:'A*'});
  const d=engine.calculateMultiChoiceRoutes({sourcePoint:request.sourcePoint,destinationPoint:request.destinationPoint,mode:'trekking',profile:'balanced',algorithm:'Dijkstra'});
  assert.equal(a.success,true,a.message);assert.equal(d.success,true,d.message);
  assert.equal(a.availableRoutes[0].totalOptimizationCost,d.availableRoutes[0].totalOptimizationCost);
  assert.deepEqual(a.availableRoutes[0].routeCoordinates,d.availableRoutes[0].routeCoordinates);
});
