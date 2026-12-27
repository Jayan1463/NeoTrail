import type { DemService } from "../dem/demService";
import { importTrailText } from "./dataImport";

type Path = [Record<string, string>, [number, number][]];

// Restrict the graph to the active elevation window. Never bridge gaps
// across the edge of the window or extrapolate the terrain beyond it.
export function ghatsTrails(dem: DemService) {
  const { minLat, maxLat, minLon, maxLon } = dem.getDataset().bounds;
  const paths: Path[] = require("../../data/trails/n11e076.json");
  const features = [];
  for (const [properties, points] of paths) {
    let coordinates: [number, number][] = [];
    for (let i = 0; i <= points.length; i++) {
      const p = points[i];
      if (
        p &&
        p[0] >= minLon &&
        p[0] <= maxLon &&
        p[1] >= minLat &&
        p[1] <= maxLat
      ) {
        coordinates.push(p);
      } else if (coordinates.length) {
        if (coordinates.length > 1)
          features.push({
            type: "Feature",
            properties,
            geometry: { type: "LineString", coordinates },
          });
        coordinates = [];
      }
    }
  }
  if (!features.length) return;
  return importTrailText(
    JSON.stringify({ type: "FeatureCollection", features }),
    "geojson",
    dem,
    "Western Ghats · OpenStreetMap",
  );
}
