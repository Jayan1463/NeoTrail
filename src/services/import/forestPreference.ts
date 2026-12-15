import type { TerrainCellOverlay } from "../routing/offTrailRoutingEngine";
export type ForestPreference = "neutral" | "prefer" | "avoid";
export function applyForestPreference(
  overlays: TerrainCellOverlay[] | undefined,
  preference: ForestPreference = "neutral",
) {
  if (
    preference !== "neutral" &&
    !overlays?.some((cell) => cell.landCoverClass !== undefined)
  )
    throw new Error(
      "Forest preference needs classified land-cover data. Use the supplied regional coverage or import a WorldCover raster.",
    );
  return overlays?.map((cell) => {
    if (!cell.landCoverClass || cell.blocked || preference === "neutral")
      return cell;
    return {
      ...cell,
      landCoverMultiplier:
        preference === "prefer"
          ? cell.landCoverClass === 10
            ? 1
            : Math.max(2, cell.landCoverMultiplier ?? 1)
          : cell.landCoverClass === 10
            ? 5
            : cell.landCoverMultiplier,
    };
  });
}
