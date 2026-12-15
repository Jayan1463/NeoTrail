import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.cjs";
const { routeCurve } = loadCore("src/components/routeCurve.ts");
const { distanceMeters } = loadCore("src/model/hike.ts");

test("display curves preserve endpoints and bound corner rounding without mutating the navigation route", () => {
  const points = [
    { latitude: 11, longitude: 76 },
    { latitude: 11, longitude: 76.001 },
    { latitude: 11.001, longitude: 76.001 },
  ];
  const original = structuredClone(points);
  const curve = routeCurve(points);
  assert.deepEqual(curve[0], points[0]);
  assert.deepEqual(curve.at(-1), points.at(-1));
  assert.deepEqual(points, original);
  assert.ok(curve.length > points.length);
  for (const point of curve.slice(1, -1))
    assert.ok(distanceMeters(point, points[1]) <= 6.01);
});

test("short routes, repeated vertices and date-line crossings remain finite", () => {
  assert.deepEqual(routeCurve([]), []);
  const a = { latitude: 0, longitude: 179.99 },
    b = { latitude: 0, longitude: -179.99 };
  for (const route of [
    [a],
    [a, b],
    [a, a, b],
    [a, b, { latitude: 1, longitude: -179.99 }],
  ]) {
    const curve = routeCurve(route);
    assert.deepEqual(curve[0], route[0]);
    assert.deepEqual(curve.at(-1), route.at(-1));
    assert.ok(
      curve.every(
        (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude),
      ),
    );
  }
});
