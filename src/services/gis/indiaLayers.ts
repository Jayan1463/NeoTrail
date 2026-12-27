import type { TrackPoint } from "../../model/hike";

// FAO–UNESCO 1974 legend. Keep the source code alongside the broad soil group.
const groups: Record<string, string> = {
  A: "Acrisols",
  B: "Cambisols",
  F: "Ferralsols",
  G: "Gleysols",
  H: "Phaeozems",
  I: "Lithosols",
  J: "Fluvisols",
  L: "Luvisols",
  N: "Nitosols",
  O: "Histosols",
  Q: "Arenosols",
  R: "Regosols",
  V: "Vertisols",
  X: "Xerosols",
  Y: "Yermosols",
  Z: "Solonchaks",
};
type Polygon = [number, number, number, number, string, number[][]];

function contains(ring: number[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const a = ring[i + 1],
      b = ring[j + 1];
    if (
      a > y !== b > y &&
      x < ring[i] + ((ring[j] - ring[i]) * (y - a)) / (b - a)
    )
      inside = !inside;
  }
  return inside;
}

export function soilAt({ latitude: y, longitude: x }: TrackPoint) {
  if (x < 65 || x > 100 || y < 6 || y > 39) return;
  const polygons: Polygon[] = require("../../data/indiaSoils.json");
  for (const [west, south, east, north, code, rings] of polygons) {
    if (x < west || x > east || y < south || y > north) continue;
    if (
      !contains(rings[0], x, y) ||
      rings.some((r, i) => i > 0 && contains(r, x, y))
    )
      continue;
    if (code === "GL" || code === "WR" || !groups[code[0]]) return;
    return groups[code[0]] + " (" + code + ")";
  }
}

export function ndviAt(point: TrackPoint): number | undefined {
  const {
    west,
    north,
    width,
    height,
    cells,
  } = require("../../data/coimbatoreNdvi.json");
  const row = Math.floor((north - point.latitude) / height);
  const col = Math.floor((point.longitude - west) / width);
  return cells[row]?.[col] ?? undefined;
}
