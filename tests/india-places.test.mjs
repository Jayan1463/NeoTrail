import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";
const { findIndiaPlaces: find } = loadCore(
  "src/services/geocoding/indiaPlaces.ts",
);
const index = loadCore("src/data/indiaPlaces.json");
const shimla = find("Places", "  SHIMLA ")[0];

test("India extract has sorted, valid WGS84 coordinates and real categories", () => {
  for (const rows of Object.values(index)) {
    assert.ok(rows.length > 1000);
    let prev = -90;
    for (const [lat, lon, type, label] of rows) {
      assert.ok(lat >= prev && lat >= 6 && lat < 39 && lon >= 65 && lon < 100);
      assert.ok(type && typeof label === "string");
      prev = lat;
    }
  }
});
test("offline aliases, duplicate names and empty input", () => {
  assert.ok(Math.abs(shimla.latitude - 31.104) < 0.01);
  assert.match(find("Places", "Ooty")[0].name, /Udhagamandalam/);
  assert.ok(find("Places", "Manali", shimla)[0].latitude > 32);
  assert.deepEqual(find("Places", " "), []);
  assert.deepEqual(find("Water", ""), []);
  assert.deepEqual(find("Help", "", { latitude: 0, longitude: 0 }), []);
});
test("nearby options are ranked by distance to the selected point and respect filters", () => {
  for (const [group, type] of [
    ["Help", "police"],
    ["Help", "hospital"],
    ["Help", "fire_station"],
    ["Water", "drinking_water"],
    ["Water", "spring"],
    ["Rest", "camp_site"],
    ["Rest", "shelter"],
    ["Rest", "alpine_hut"],
  ]) {
    const [latitude, longitude] = index[group].find((r) => r[2] === type);
    const hits = find(group, "", { latitude, longitude }, [type]);
    assert.equal(hits[0].km, 0);
    assert.ok(
      hits.length <= 6 &&
        hits.every(
          (r, i) =>
            r.kind === type.replaceAll("_", " ") &&
            r.km <= 50 &&
            (!i || hits[i - 1].km <= r.km),
        ),
    );
  }
  for (const group of ["Water", "Help", "Rest"])
    assert.ok(find(group, "", shimla).length);
});

test("planner weather labels distinguish snow, fog, precipitation and storms", () => {
  const { weatherLabel } = loadCore("src/services/operationsProviders.ts", {
    "@react-native-async-storage/async-storage": {},
  });
  for (const [code, label] of [
    [0, "Clear"],
    [45, "Fog"],
    [53, "Drizzle"],
    [67, "Freezing precipitation"],
    [85, "Snow"],
    [95, "Thunderstorm"],
    [999, "Unknown conditions"],
  ])
    assert.equal(weatherLabel(code), label);
});
