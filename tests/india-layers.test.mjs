import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";

const { soilAt, ndviAt } = loadCore("src/services/gis/indiaLayers.ts");
const { findIndiaPlaces } = loadCore("src/services/geocoding/indiaPlaces.ts");
const city = findIndiaPlaces("Places", "Coimbatore")[0];

test("soil and NDVI resolve independently within their coverage", () => {
  assert.equal(city.kind, "city");
  assert.equal(soilAt(city), "Luvisols (Lc)");
  assert.equal(ndviAt(city), 0.3);
  const shimla = { latitude: 31.1, longitude: 77.17 };
  assert.equal(soilAt(shimla), "Cambisols (Be)");
  assert.equal(ndviAt(shimla), undefined);
  assert.equal(soilAt({ latitude: 9, longitude: 70 }), undefined);
});

test("district and filtered tap supplement the national places without duplicates", () => {
  assert.equal(
    findIndiaPlaces("Places", "Coimbatore district")[0].kind,
    "district",
  );
  const taps = findIndiaPlaces(
    "Water",
    "",
    { latitude: 11.08201, longitude: 76.91539 },
    ["drinking_water"],
  );
  assert.equal(taps[0].km, 0);
  assert.equal(new Set(taps.map((t) => t.longitude)).size, taps.length);
  const extra = loadCore("src/data/indiaSupplement.json");
  assert.equal(extra.Water.length, 1);
  assert.equal(extra.Rest.length, 0);
});

test("forecast uses the interval containing current time and preserves missing data", async (t) => {
  const { operationsProviders } = loadCore(
    "src/services/operationsProviders.ts",
    { "@react-native-async-storage/async-storage": {} },
  );
  const hourly = {
    time: [3600, 7200],
    precipitation_probability: [1, 75],
    precipitation: [0, 2.1],
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(url, /hourly=precipitation_probability,precipitation/);
    return {
      ok: true,
      json: async () => ({
        current: {
          time: 4500,
          temperature_2m: 22,
          wind_speed_10m: 5,
          weather_code: 2,
        },
        hourly,
      }),
    };
  });
  const read = async () => (await operationsProviders.weather.load(city)).value;
  assert.deepEqual((await read()).precipitation, {
    probability: 75,
    mm: 2.1,
    endsAt: 7200000,
  });
  hourly.precipitation[1] = null;
  assert.equal((await read()).precipitation, undefined);
});

test("offline Coimbatore hiking uses the supplied paths with the bundled DEM", async () => {
  const { readFileSync } = await import("node:fs");
  const { regionalHeader, regionalWindow } = loadCore(
    "src/services/dem/regionalWindow.ts",
  );
  const meta = loadCore("assets/terrain/n11e076.json");
  const bytes = readFileSync("assets/terrain/n11e076-elevation.dem");
  const source = { latitude: 11.0004769, longitude: 76.981935 };
  const destination = { latitude: 11.0003531, longitude: 76.9736049 };
  const window = regionalWindow(meta, source, destination);
  const dem = regionalHeader(
    meta,
    window,
    window.rowIndexes.map((row) =>
      window.colIndexes.map(
        (col) =>
          bytes.readInt16LE((row * meta.cols + col) * 2) * meta.elevationScale,
      ),
    ),
  );
  const { DEFAULT_TERRAIN_SETTINGS } = loadCore(
    "src/services/storage/terrainSettings.ts",
    { "@react-native-async-storage/async-storage": {} },
  );
  const { planRoute } = loadCore("src/services/planning.ts", {
    "./dem/regionalTerrain": {
      loadRegionalTerrain: async () => ({ dem, overlays: [] }),
    },
    "./dem/remoteRasterTerrain": {},
    "./import/importStorage": {
      loadImportedWorkspace: async () => ({ workspace: {} }),
      saveImportedWorkspace: async () => {},
    },
    "./import/overpassTrails": {
      fetchOverpassTrails: async () => {
        throw new Error("Offline");
      },
    },
    "./storage/terrainSettings": {
      loadTerrainSettings: async () => DEFAULT_TERRAIN_SETTINGS,
    },
  });
  for (const download of [false, true]) {
    const result = await planRoute(
      {
        source,
        destination,
        kind: "trail",
        mode: "trekking",
        download,
        profile: "balanced",
      },
      () => {},
    );
    assert.match(result.dataSummary, /OpenStreetMap/);
    assert.ok(result.choices[0].points.length > 10);
    assert.equal(result.checks.length, 7);
    assert.ok(
      result.checks.every(
        (c) => c.matched && c.aStar.success && c.dijkstra.success,
      ),
    );
  }
});
