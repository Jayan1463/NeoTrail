import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";
const { mapBounds, mapLineData } = loadCore("src/services/maps/mapGeometry.ts");
const point = (latitude, longitude) => ({ latitude, longitude });

test("map lines preserve recording gaps and never bridge invalid GPS fixes", () => {
  const points = [
    point(11, 76),
    point(11.01, 76.01),
    point(12, 77),
    point(12.01, 77.01),
  ];
  assert.deepEqual(mapLineData(points, [0, 2], false).geometry.coordinates, [
    [
      [76, 11],
      [76.01, 11.01],
    ],
    [
      [77, 12],
      [77.01, 12.01],
    ],
  ]);
  const invalid = [...points.slice(0, 2), point(NaN, 77), ...points.slice(2)];
  assert.equal(mapLineData(invalid, [0], true).geometry.coordinates.length, 2);
  assert.deepEqual(points, [
    point(11, 76),
    point(11.01, 76.01),
    point(12, 77),
    point(12.01, 77.01),
  ]);
});

test("map framing fits date-line crossings locally and clamps polar coordinates", () => {
  const bounds = mapBounds([point(10, 179.9), point(11, -179.9)]);
  assert.ok(bounds[2] - bounds[0] < 0.21);
  assert.ok(bounds[1] <= 10 && bounds[3] >= 11);
  const polar = mapBounds([point(90, 76)]);
  assert.ok(polar[1] < polar[3]);
  assert.ok(polar[3] <= 85.0511);
  assert.equal(mapBounds([point(NaN, 0)]), null);
});

test("map framing handles long recorded tracks without a large argument spread", () => {
  const track = Array.from({ length: 150000 }, (_, i) =>
    point(11 + i / 10000000, 76 + i / 10000000),
  );
  const bounds = mapBounds(track);
  assert.ok(bounds[0] <= 76 && bounds[2] >= track.at(-1).longitude);
  assert.ok(bounds[1] <= 11 && bounds[3] >= track.at(-1).latitude);
});
