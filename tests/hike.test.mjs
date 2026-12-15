import test from "node:test";
import assert from "node:assert/strict";
import {
  distanceMeters,
  importGpx,
  exportGpx,
  trackStats,
  trackReducer,
  emptyTrack,
  elapsedSeconds,
  checkpointTrack,
  restoreTrack,
} from "../src/model/hike.ts";

test("recovery freezes elapsed time and preserves points without counting time while closed", () => {
  let state = trackReducer(emptyTrack(), { type: "start", now: 1000 });
  state = trackReducer(state, {
    type: "point",
    point: { latitude: 12, longitude: 77, timestamp: 2000 },
  });
  const recovered = restoreTrack(
    JSON.parse(JSON.stringify(checkpointTrack(state, 5000))),
  );
  assert.equal(elapsedSeconds(recovered, 86400000), 4);
  assert.equal(recovered.phase, "paused");
  assert.deepEqual(recovered.points, state.points);
});
test("corrupt track backups cannot enter the recording state", () => {
  for (const data of [
    null,
    {},
    { ...emptyTrack(), points: [null] },
    { ...emptyTrack(), accumulatedMs: -1 },
    { ...emptyTrack(), segmentStarts: [100] },
  ])
    assert.throws(() => restoreTrack(data));
});
test("stale location timestamps and impossible state changes are ignored", () => {
  const initial = emptyTrack();
  assert.equal(trackReducer(initial, { type: "resume", now: 1 }), initial);
  let state = trackReducer(initial, { type: "start", now: 0 });
  state = trackReducer(state, {
    type: "point",
    point: { latitude: 0, longitude: 0, timestamp: 2000 },
  });
  const stale = trackReducer(state, {
    type: "point",
    point: { latitude: 1, longitude: 1, timestamp: 1000 },
  });
  assert.equal(stale, state);
  assert.equal(trackReducer(state, { type: "start", now: 2000 }), state);
});

test("distance handles the date line and identical points", () => {
  assert.equal(
    distanceMeters(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 0 },
    ),
    0,
  );
  assert.ok(
    Math.abs(
      distanceMeters(
        { latitude: 0, longitude: 179.999 },
        { latitude: 0, longitude: -179.999 },
      ) - 222.39,
    ) < 1,
  );
});
test("paused recording excludes time and incoming points; resume starts a segment", () => {
  let s = trackReducer(emptyTrack(), { type: "start", now: 1000 });
  s = trackReducer(s, {
    type: "point",
    point: { latitude: 0, longitude: 0, timestamp: 2000 },
  });
  s = trackReducer(s, { type: "pause", now: 6000 });
  s = trackReducer(s, { type: "point", point: { latitude: 1, longitude: 1 } });
  assert.equal(s.points.length, 1);
  assert.equal(elapsedSeconds(s, 100000), 5);
  s = trackReducer(s, { type: "resume", now: 10000 });
  s = trackReducer(s, {
    type: "point",
    point: { latitude: 1, longitude: 1, timestamp: 11000 },
  });
  assert.equal(elapsedSeconds(s, 12000), 7);
  assert.equal(trackStats(s.points, s.segmentStarts).distance, 0);
});
test("GPX round trip preserves named coordinates and elevation", () => {
  const hike = importGpx(
    '<gpx><trk><name>A &amp; B</name><trkseg><trkpt lat="12" lon="77"><ele>100</ele></trkpt><trkpt lat="12.01" lon="77.01"><ele>110</ele></trkpt></trkseg></trk></gpx>',
  );
  assert.equal(hike.name, "A & B");
  assert.equal(trackStats(hike.points).ascent, 10);
  assert.deepEqual(importGpx(exportGpx(hike)).points, hike.points);
});
test("GPX rejects malformed files, entities, missing and invalid coordinates", () => {
  for (const xml of [
    "<gpx>",
    "<gpx/>",
    "<!DOCTYPE x><gpx/>",
    '<gpx><rte><rtept lat="91" lon="0"/><rtept lat="0" lon="0"/></rte></gpx>',
    '<gpx><rte><rtept lon="0"/><rtept lat="0" lon="0"/></rte></gpx>',
  ])
    assert.throws(() => importGpx(xml));
});
test("namespaced routes import without timestamps", () => {
  const h = importGpx(
    '<g:gpx xmlns:g="test"><g:rte><g:name>Route</g:name><g:rtept lat="0" lon="0"/><g:rtept lat="0.01" lon="0.01"/></g:rte></g:gpx>',
  );
  assert.equal(h.points.length, 2);
  assert.equal(h.durationSeconds, 0);
});
test("discontinuous GPX segments are preserved through export without phantom distance", () => {
  const h = importGpx(
    '<gpx><trk><trkseg><trkpt lat="0" lon="0"/><trkpt lat="0" lon="0.001"/></trkseg><trkseg><trkpt lat="10" lon="10"/><trkpt lat="10" lon="10.001"/></trkseg></trk></gpx>',
  );
  assert.deepEqual(h.segmentStarts, [0, 2]);
  assert.ok(trackStats(h.points, h.segmentStarts).distance < 225);
  assert.deepEqual(importGpx(exportGpx(h)).segmentStarts, [0, 2]);
});
