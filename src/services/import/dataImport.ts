import { XMLParser, XMLValidator } from "fast-xml-parser";
import { DEMDatasetHeader } from "../../types/dem";
import {
  TrailNetworkDataset,
  TrailNode,
  TrailSegment,
} from "../../types/trail";
import { DemService } from "../dem/demService";
import { polylineDistanceMeters } from "../gis/polyline";
import { TerrainCellOverlay } from "../routing/offTrailRoutingEngine";

export const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
export function validateCRS(crs: unknown, implicitWgs84 = false): void {
  if (crs === undefined && implicitWgs84) return;
  if (
    ![
      "EPSG:4326",
      "urn:ogc:def:crs:OGC:1.3:CRS84",
      "urn:ogc:def:crs:EPSG::4326",
      "OGC:CRS84",
    ].includes(String(crs))
  )
    throw new Error(
      "Unsupported or missing CRS. Reproject to WGS84 / EPSG:4326 before importing.",
    );
}
function coordinate(raw: unknown): [number, number] {
  if (
    !Array.isArray(raw) ||
    raw.length < 2 ||
    !raw
      .slice(0, 2)
      .every((v) => typeof v === "number" && Number.isFinite(v)) ||
    Math.abs(raw[0]) > 180 ||
    Math.abs(raw[1]) > 85
  )
    throw new Error(
      "Invalid WGS84 coordinate. Expected [longitude, latitude] within ±85° latitude.",
    );
  return [raw[1], raw[0]];
}
export function validateDem(value: unknown): DEMDatasetHeader {
  const d = value as DEMDatasetHeader;
  if (!d || typeof d !== "object") throw new Error("Invalid DEM document.");
  validateCRS(d.crs);
  const { rows, cols } = d.dimensions ?? {};
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(cols) ||
    rows < 2 ||
    cols < 2 ||
    rows * cols > 1_000_000
  )
    throw new Error(
      "DEM must have 2 or more rows/columns and at most 1,000,000 cells.",
    );
  const b = d.bounds;
  if (
    !b ||
    !Object.values(b).every(Number.isFinite) ||
    b.minLat >= b.maxLat ||
    b.minLon >= b.maxLon ||
    b.minLat < -85 ||
    b.maxLat > 85 ||
    b.minLon < -180 ||
    b.maxLon > 180 ||
    b.maxLon - b.minLon > 180
  )
    throw new Error("Invalid DEM bounds or antimeridian-crossing grid.");
  if (
    !Array.isArray(d.elevations) ||
    d.elevations.length !== rows ||
    d.elevations.some(
      (r) =>
        !Array.isArray(r) ||
        r.length !== cols ||
        r.some((v) => typeof v !== "number" || !Number.isFinite(v)),
    )
  )
    throw new Error("DEM grid dimensions or values are invalid.");
  if (
    !Number.isFinite(d.nodataValue) ||
    !Number.isFinite(d.resolutionMeters) ||
    d.resolutionMeters <= 0
  )
    throw new Error(
      "DEM requires a finite NoData value and positive resolution in meters.",
    );
  if (typeof d.dataset !== "string" || typeof d.source !== "string")
    throw new Error("DEM requires dataset and source metadata.");
  return d;
}

export interface TerrainCostSurfacePackage {
  version: 1;
  dem: DEMDatasetHeader;
  overlays: TerrainCellOverlay[];
}
export function validateTerrainCostSurfacePackage(
  value: unknown,
): TerrainCostSurfacePackage {
  const p = value as TerrainCostSurfacePackage;
  if (!p || p.version !== 1 || !Array.isArray(p.overlays))
    throw new Error(
      "Terrain package requires version 1, a DEM, and an overlays array.",
    );
  const dem = validateDem(p.dem);
  const { rows, cols } = dem.dimensions;
  if (p.overlays.length > rows * cols)
    throw new Error("Terrain package has more overlays than DEM cells.");
  const seen = new Set<string>();
  const overlays = p.overlays.map((item, index) => {
    if (
      !item ||
      !Number.isInteger(item.row) ||
      !Number.isInteger(item.col) ||
      item.row < 0 ||
      item.col < 0 ||
      item.row >= rows ||
      item.col >= cols
    )
      throw new Error(`Overlay ${index} is outside DEM bounds.`);
    const key = `${item.row}:${item.col}`;
    if (seen.has(key))
      throw new Error(`Overlay ${index} duplicates DEM cell ${key}.`);
    seen.add(key);
    if (item.blocked !== undefined && typeof item.blocked !== "boolean")
      throw new Error(`Overlay ${index} has an invalid blocked flag.`);
    if (
      item.landCoverMultiplier !== undefined &&
      (!Number.isFinite(item.landCoverMultiplier) ||
        item.landCoverMultiplier < 1 ||
        item.landCoverMultiplier > 100)
    )
      throw new Error(`Overlay ${index} land-cover multiplier must be 1–100.`);
    if (
      item.hazardPenalty !== undefined &&
      (!Number.isFinite(item.hazardPenalty) ||
        item.hazardPenalty < 0 ||
        item.hazardPenalty > 1e9)
    )
      throw new Error(`Overlay ${index} hazard penalty is invalid.`);
    if (
      item.confidence !== undefined &&
      (!Number.isFinite(item.confidence) ||
        item.confidence < 0 ||
        item.confidence > 1)
    )
      throw new Error(`Overlay ${index} confidence must be 0–1.`);
    return { ...item };
  });
  return { version: 1, dem, overlays };
}
export async function importGeoTiff(
  buffer: ArrayBuffer,
  name: string,
): Promise<DEMDatasetHeader> {
  if (buffer.byteLength > MAX_IMPORT_BYTES)
    throw new Error("GeoTIFF exceeds 32 MB. Crop the study region first.");
  const { fromArrayBuffer } = await import("geotiff");
  const tiff = await fromArrayBuffer(buffer);
  const image = await tiff.getImage();
  const keys = image.getGeoKeys() ?? {};
  if (
    keys.GeographicTypeGeoKey !== 4326 ||
    (keys.ProjectedCSTypeGeoKey && keys.ProjectedCSTypeGeoKey !== 0)
  )
    throw new Error(
      "GeoTIFF must declare geographic EPSG:4326. Reproject it before import.",
    );
  const directory = image.getFileDirectory() as unknown as Record<
    string,
    unknown
  >;
  if (![1, 5, 7, 8, 32946, 32773].includes(Number(directory.Compression ?? 1)))
    throw new Error(
      "Unsupported DEM compression. Export an uncompressed, LZW or Deflate GeoTIFF.",
    );
  if (directory.ModelTransformation)
    throw new Error(
      "Rotated GeoTIFFs are unsupported. Warp to a north-up grid first.",
    );
  const [dx, dy] = image.getResolution();
  if (!(dx > 0 && dy < 0))
    throw new Error(
      "GeoTIFF must be north-up with positive x and negative y resolution.",
    );
  const cols = image.getWidth(),
    rows = image.getHeight();
  if (rows < 2 || cols < 2 || rows * cols > 1_000_000)
    throw new Error(
      "Crop/resample DEM to at most 1,000,000 cells before import.",
    );
  const [minX, , , maxY] = image.getBoundingBox();
  const raster = await image.readRasters({ samples: [0], interleave: true });
  const nodataValue = image.getGDALNoData() ?? -9999;
  const elevations = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const v = Number(raster[r * cols + c]);
      return Number.isFinite(v) ? v : -9999;
    }),
  );
  // DemService interpolates sample centers, not pixel outer edges.
  const halfPixel = keys.GTRasterTypeGeoKey === 2 ? 0 : 0.5;
  return validateDem({
    dataset: name,
    source: "User GeoTIFF",
    crs: "EPSG:4326",
    dimensions: { rows, cols },
    bounds: {
      minLat: maxY + (rows - 1 + halfPixel) * dy,
      maxLat: maxY + halfPixel * dy,
      minLon: minX + halfPixel * dx,
      maxLon: minX + (cols - 1 + halfPixel) * dx,
    },
    resolutionMeters: Math.abs(dy) * 111320,
    verticalAccuracyMeters: 0,
    nodataValue: Number.isFinite(nodataValue) ? nodataValue : -9999,
    elevations,
  });
}

type Line = {
  coordinates: [number, number][];
  properties: Record<string, unknown>;
};
export function importTrailText(
  text: string,
  format: "gpx" | "geojson",
  dem: DemService,
  name = "Imported trails",
): TrailNetworkDataset {
  if (text.length > MAX_IMPORT_BYTES)
    throw new Error("Trail file exceeds 32 MB.");
  const lines: Line[] = [];
  if (format === "geojson") {
    const doc = JSON.parse(text);
    validateCRS(doc.crs?.properties?.name, !doc.crs);
    const features =
      doc.type === "FeatureCollection"
        ? doc.features
        : doc.type === "Feature"
          ? [doc]
          : [{ geometry: doc, properties: {} }];
    if (!Array.isArray(features)) throw new Error("Invalid GeoJSON features.");
    for (const feature of features) {
      const geometry = feature.geometry;
      const properties = feature.properties ?? {};
      if (
        !geometry ||
        !["LineString", "MultiLineString"].includes(geometry.type)
      )
        throw new Error(
          "Only LineString and MultiLineString trail geometries are supported.",
        );
      const parts =
        geometry.type === "LineString"
          ? [geometry.coordinates]
          : geometry.coordinates;
      for (const part of parts) {
        if (!Array.isArray(part)) throw new Error("Invalid trail coordinates.");
        lines.push({ coordinates: part.map(coordinate), properties });
      }
    }
  } else {
    if (/<!DOCTYPE|<!ENTITY/i.test(text))
      throw new Error(
        "GPX external entities and document types are not supported.",
      );
    if (XMLValidator.validate(text) !== true)
      throw new Error("Malformed GPX XML.");
    const doc = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "",
      removeNSPrefix: true,
      processEntities: false,
    }).parse(text);
    if (!doc.gpx) throw new Error("Expected a GPX document in WGS84.");
    const array = (v: unknown): any[] =>
      v === undefined ? [] : Array.isArray(v) ? v : [v];
    const add = (points: any[], properties: Record<string, unknown>) =>
      lines.push({
        coordinates: points.map((p) =>
          coordinate([Number(p.lon), Number(p.lat)]),
        ),
        properties,
      });
    for (const track of array(doc.gpx.trk))
      for (const seg of array(track.trkseg))
        add(array(seg.trkpt), { name: track.name });
    for (const route of array(doc.gpx.rte))
      add(array(route.rtept), { name: route.name });
  }
  if (
    !lines.length ||
    lines.some((l) => l.coordinates.length < 2) ||
    lines.reduce((n, l) => n + l.coordinates.length, 0) > 100_000
  )
    throw new Error(
      "Import needs trail lines with at least two points; maximum 100,000 vertices.",
    );
  const nodes: TrailNode[] = [],
    segments: TrailSegment[] = [];
  const nodeIds = new Map<string, string>();
  const nodeFor = (p: [number, number], level: unknown) => {
    const key = JSON.stringify([p, level ?? 0]);
    let id = nodeIds.get(key);
    if (id) return id;
    id = `import-node-${nodes.length}`;
    nodeIds.set(key, id);
    const elevation = dem.getElevationAtPoint({
      latitude: p[0],
      longitude: p[1],
    }).elevationMeters;
    nodes.push({
      id,
      name: `Imported junction ${nodes.length + 1}`,
      lat: p[0],
      lng: p[1],
      type: "junction",
      elevationMeters: elevation ?? undefined,
    });
    return id;
  };
  // Join only explicit, identical vertices on the same level. Never invent crossing connections.
  for (const line of lines)
    for (let i = 1; i < line.coordinates.length; i++) {
      const coords = [line.coordinates[i - 1], line.coordinates[i]];
      if (Math.abs(coords[0][1] - coords[1][1]) > 180)
        throw new Error("Split antimeridian-crossing geometry before import.");
      const distance = polylineDistanceMeters(coords);
      if (distance < 0.01) continue;
      const p = line.properties;
      const reverse = p.oneway === -1 || p.oneway === "-1";
      if (reverse) coords.reverse();
      const startNodeId = nodeFor(coords[0], p.level),
        endNodeId = nodeFor(coords[1], p.level);
      const bool = (v: unknown) => v === true || v === "yes";
      segments.push({
        id: `import-edge-${segments.length}`,
        name: typeof p.name === "string" ? p.name : "Imported trail",
        startNodeId,
        endNodeId,
        distanceMeters: distance,
        coordinates: coords,
        status:
          p.status === "closed" || p.status === "restricted"
            ? p.status
            : "open",
        difficulty: "moderate",
        bidirectional:
          !reverse && p.oneway !== true && p.oneway !== "yes" && p.oneway !== 1,
        surface: typeof p.surface === "string" ? p.surface : "unknown",
        highway: typeof p.highway === "string" ? p.highway : "path",
        tracktype: typeof p.tracktype === "string" ? p.tracktype : undefined,
        access: {
          trekking:
            p.foot !== false &&
            p.foot !== "no" &&
            p.foot !== "private" &&
            p.access !== "private" &&
            p.access !== "no",
          jeep: bool(p.motor_vehicle),
          motorcycle: bool(p.motorcycle),
          mountainBike: bool(p.bicycle),
        },
      });
    }
  if (!segments.length)
    throw new Error("Import has no nonzero trail segments.");
  return {
    areaName: name,
    region: "User supplied WGS84 dataset",
    disclaimer:
      "User-supplied geometry; access and trail conditions are unverified.",
    nodes,
    segments,
  };
}
