import { File, Paths } from "expo-file-system";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEMDatasetHeader } from "../../types/dem";
import { TrailNetworkDataset } from "../../types/trail";
import {
  validateDem,
  importTrailText,
  validateTerrainCostSurfacePackage,
} from "./dataImport";
import { DemService, demService } from "../dem/demService";
import { TerrainCellOverlay } from "../routing/offTrailRoutingEngine";
export interface ImportedWorkspace {
  origin?: "manual" | "bundled" | "download";
  dem?: DEMDatasetHeader;
  overlays?: TerrainCellOverlay[];
  overlaySource?: string;
  trailText?: string;
  trailFormat?: "gpx" | "geojson";
  trailName?: string;
}
const KEY = "@neotrail/import-workspace/v1";
const validName = (name: string) =>
  /^terrain-workspace-[a-z0-9-]+\.json$/.test(name);
export async function saveImportedWorkspace(
  value: ImportedWorkspace,
): Promise<void> {
  const oldName = await AsyncStorage.getItem(KEY);
  const name = `terrain-workspace-${Date.now()}-${Math.random().toString(36).slice(2)}.json`;
  const file = new File(Paths.document, name);
  // Commit a new complete file, then atomically replace its small manifest pointer.
  await file.write(JSON.stringify(value));
  try {
    await AsyncStorage.setItem(KEY, name);
  } catch (error) {
    file.delete();
    throw error;
  }
  if (oldName && validName(oldName)) {
    try {
      const old = new File(Paths.document, oldName);
      if (old.exists) old.delete();
    } catch {
      /* New snapshot remains valid if old-file cleanup fails. */
    }
  }
}
export async function loadImportedWorkspace(): Promise<{
  workspace: ImportedWorkspace;
  dataset?: TrailNetworkDataset;
  dem: DemService;
}> {
  const name = await AsyncStorage.getItem(KEY);
  if (!name) return { workspace: {}, dem: demService };
  if (!validName(name)) throw new Error("Invalid workspace manifest.");
  const workspace = JSON.parse(
    await new File(Paths.document, name).text(),
  ) as ImportedWorkspace;
  if (workspace.overlays)
    validateTerrainCostSurfacePackage({
      version: 1,
      dem: workspace.dem,
      overlays: workspace.overlays,
    });
  const dem = workspace.dem
    ? new DemService(validateDem(workspace.dem))
    : demService;
  const dataset =
    workspace.trailText && workspace.trailFormat
      ? importTrailText(
          workspace.trailText,
          workspace.trailFormat,
          dem,
          workspace.trailName,
        )
      : undefined;
  return { workspace, dataset, dem };
}
