/* eslint-disable @typescript-eslint/no-require-imports -- Metro requires static asset references. */
import { Asset } from "expo-asset";
import { File, FileMode, Paths } from "expo-file-system";
import metadata from "../../../assets/terrain/n11e076.json";
import { regionalWindow, regionalHeader } from "./regionalWindow";
import type { LatLngPoint } from "../../types/trail";
import type { TerrainCellOverlay } from "../routing/offTrailRoutingEngine";
import { WORLD_COVER_COSTS } from "../import/worldCover";
export const regionalTerrainMetadata = metadata;
async function storedAsset(module: number, name: string, size: number) {
  const file = new File(Paths.document, name);
  if (file.exists && file.size === size) return file;
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  if (!asset.localUri)
    throw new Error(
      "Regional terrain asset could not be loaded. Connect once to prepare offline data.",
    );
  await new File(asset.localUri).copy(file, { overwrite: true });
  return file;
}
export async function loadRegionalTerrain(
  source: LatLngPoint,
  destination: LatLngPoint,
  progress: (message: string) => void,
) {
  const window = regionalWindow(metadata, source, destination);
  if (!window) return null;
  progress("Loading your Copernicus DEM and ESA forest/water cover…");
  const [demFile, coverFile] = await Promise.all([
    storedAsset(
      require("../../../assets/terrain/n11e076-elevation.dem"),
      "copernicus-n11e076-v1.dem",
      metadata.rows * metadata.cols * 2,
    ),
    storedAsset(
      require("../../../assets/terrain/n11e076-classes.cover"),
      "worldcover-n11e076-v1.cover",
      metadata.rows * metadata.cols,
    ),
  ]);
  const dh = demFile.open(FileMode.ReadOnly),
    ch = coverFile.open(FileMode.ReadOnly);
  const elevations: number[][] = [],
    overlays: TerrainCellOverlay[] = [];
  const classes: Record<number, number> = {};
  try {
    for (let r = 0; r < window.rowIndexes.length; r++) {
      const row = window.rowIndexes[r],
        col0 = window.colIndexes[0],
        width = window.colIndexes.at(-1)! - col0 + 1;
      dh.offset = (row * metadata.cols + col0) * 2;
      ch.offset = row * metadata.cols + col0;
      const [bytes, cover] = await Promise.all([
        dh.readBytes(width * 2),
        ch.readBytes(width),
      ]);
      if (bytes.length !== width * 2 || cover.length !== width)
        throw new Error("Regional terrain asset is incomplete.");
      const view = new DataView(
          bytes.buffer,
          bytes.byteOffset,
          bytes.byteLength,
        ),
        values: number[] = [];
      for (let c = 0; c < window.colIndexes.length; c++) {
        const at = window.colIndexes[c] - col0,
          raw = view.getInt16(at * 2, true),
          landCoverClass = cover[at],
          rule = WORLD_COVER_COSTS[landCoverClass];
        values.push(
          raw === metadata.nodataEncoded
            ? -9999
            : raw * metadata.elevationScale,
        );
        classes[landCoverClass] = (classes[landCoverClass] ?? 0) + 1;
        overlays.push({
          row: r,
          col: c,
          blocked: rule?.blocked ?? !rule,
          landCoverMultiplier: rule?.multiplier ?? 1,
          confidence: 0.65,
          landCoverClass,
        });
      }
      elevations.push(values);
    }
  } finally {
    dh.close();
    ch.close();
  }
  return {
    dem: regionalHeader(metadata, window, elevations),
    overlays,
    source: `${metadata.landCover.dataset}; ${metadata.landCover.attribution}`,
    classes,
  };
}
