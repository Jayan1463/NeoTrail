import { Hike, TrackPoint, trackStats } from "../model/hike";
import { DemService } from "./dem/demService";
import { fetchRasterTerrain } from "./dem/remoteRasterTerrain";
import {
  loadImportedWorkspace,
  saveImportedWorkspace,
} from "./import/importStorage";
import { importTrailText } from "./import/dataImport";
import { ghatsTrails } from "./import/ghatsTrails";
import { fetchOverpassTrails } from "./import/overpassTrails";
import {
  OffTrailRoutingEngine,
  buildOffTrailInstructions,
} from "./routing/offTrailRoutingEngine";
import { TerrainRoutingEngine } from "./routing/terrainRoutingEngine";
import { calculateRealRoute } from "./routing/realRoutingService";
import { applyForestPreference } from "./import/forestPreference";
import { loadRegionalTerrain } from "./dem/regionalTerrain";
import { calculateDualProfiles, ProfileCheck } from "./routing/dualRouting";
import { loadTerrainSettings } from "./storage/terrainSettings";
import type {
  RealRouteResult,
  RouteProfileType,
  TerrainTransportationMode,
} from "../types/trail";

export type PlanningOptions = {
  source: TrackPoint;
  destination: TrackPoint;
  kind: "offTrail" | "trail" | "road";
  profile: RouteProfileType;
  mode: TerrainTransportationMode;
  download: boolean;
  forestPreference?: "neutral" | "prefer" | "avoid";
  signal?: AbortSignal;
};
export type PlannedChoice = {
  route: RealRouteResult;
  terrain?: Hike["terrain"];
  points?: TrackPoint[];
};
export async function planRoute(
  options: PlanningOptions,
  progress: (message: string) => void,
): Promise<{
  choices: PlannedChoice[];
  checks?: ProfileCheck[];
  distinctPaths?: number;
  dataSummary?: string;
}> {
  const { source, destination, kind, profile, mode } = options;
  const cancelled = () => {
    if (options.signal?.aborted)
      throw new Error("Route calculation cancelled.");
  };
  cancelled();
  if (kind === "road") {
    const route = await calculateRealRoute({
      sourcePoint: source,
      destinationPoint: destination,
      mode:
        mode === "trekking"
          ? "foot"
          : mode === "mountainBike"
            ? "bike"
            : "driving",
    });
    cancelled();
    if (!route.success) throw new Error(route.message);
    return { choices: [{ route }] };
  }
  let { workspace, dem, dataset } = await loadImportedWorkspace();
  const settings = await loadTerrainSettings();
  const manual =
    workspace.origin === "manual" ||
    (workspace.origin === undefined &&
      workspace.dem &&
      !/OpenTopoData|datasets\/dem|Copernicus DEM 2021 \/ AWS/.test(
        workspace.dem.source,
      ));
  const useRegional = !(
    manual &&
    dem.coordinateToGridCell(source) &&
    dem.coordinateToGridCell(destination)
  );
  const regional = useRegional
    ? await loadRegionalTerrain(source, destination, progress)
    : null;
  cancelled();
  if (regional) {
    workspace = {
      ...workspace,
      origin: "bundled",
      dem: regional.dem,
      overlays: regional.overlays,
      overlaySource: regional.source,
    };
    dem = new DemService(regional.dem);
    await saveImportedWorkspace(workspace);
    dataset =
      workspace.trailText && workspace.trailFormat
        ? importTrailText(
            workspace.trailText,
            workspace.trailFormat,
            dem,
            workspace.trailName,
          )
        : undefined;
  }

  if (
    !dem.coordinateToGridCell(source) ||
    !dem.coordinateToGridCell(destination)
  ) {
    if (!options.download)
      throw new Error(
        "Endpoints are outside the saved elevation coverage. Enable terrain download or import a regional DEM in Terrain & offline data.",
      );
    progress("Downloading elevation coverage…");
    const downloaded = await fetchRasterTerrain(
      source,
      destination,
      progress,
      options.signal,
    );
    const regionalDem = downloaded.dem;
    // Overlays are tied to grid indexes; never reuse them with a different raster.
    workspace = {
      ...workspace,
      dem: regionalDem,
      origin: "download",
      overlays: downloaded.overlays,
      overlaySource: downloaded.source,
    };
    cancelled();
    await saveImportedWorkspace(workspace);
    dem = new DemService(regionalDem);
    dataset =
      workspace.trailText && workspace.trailFormat
        ? importTrailText(
            workspace.trailText,
            workspace.trailFormat,
            dem,
            workspace.trailName,
          )
        : undefined;
  }
  progress("Calculating terrain routes…");
  await new Promise((resolve) => setTimeout(resolve, 30));
  const needsPaths =
    kind === "trail" &&
    !dataset?.nodes.some(
      (n) =>
        Math.abs(n.lat - source.latitude) < 0.04 &&
        Math.abs(n.lng - source.longitude) < 0.04,
    );
  let bundledPaths = false;
  let downloadError: unknown;
  if (needsPaths && options.download) {
    progress("Downloading mapped paths and forest tracks…");
    const midpoint = {
      latitude: (source.latitude + destination.latitude) / 2,
      longitude: (source.longitude + destination.longitude) / 2,
    };
    const radius = Math.min(
      5000,
      Math.max(
        1500,
        Math.ceil(dem.calculateDistanceMeters(source, destination) / 2 + 800),
      ),
    );
    let trailText: string | undefined;
    try {
      trailText = await fetchOverpassTrails(midpoint, radius);
    } catch (error) {
      if (!regional || mode !== "trekking") throw error;
      downloadError = error;
    }
    cancelled();
    if (trailText) {
      workspace = {
        ...workspace,
        trailText,
        trailFormat: "geojson",
        trailName: "OpenStreetMap paths and tracks",
      };
      dataset = importTrailText(trailText, "geojson", dem, workspace.trailName);
      await saveImportedWorkspace(workspace);
    }
  }
  if (
    needsPaths &&
    (!options.download || downloadError) &&
    regional &&
    mode === "trekking"
  ) {
    progress("Loading offline Western Ghats paths…");
    dataset = ghatsTrails(dem);
    bundledPaths = !!dataset;
    if (!dataset && downloadError) throw downloadError;
  }
  if (kind === "trail" && !dataset) {
    throw new Error(
      "No imported or downloaded trail network covers this route. Import GPX/GeoJSON paths or enable downloads.",
    );
  }
  const engine = new TerrainRoutingEngine(dataset, dem);
  const overlays = applyForestPreference(
    workspace.overlays,
    options.forestPreference,
  );
  cancelled();
  const raster = new OffTrailRoutingEngine(dem, overlays);
  const result = await calculateDualProfiles(
    async (objective, algorithm) =>
      kind === "offTrail"
        ? raster.calculateProfileRouteAsync(
            {
              sourcePoint: source,
              destinationPoint: destination,
              sourceName: "Start",
              destinationName: "Destination",
              mode,
              profile: objective,
              algorithm,
              customWeights: settings.weights,
              maximumSlopePercent: settings.maximumOffTrailSlopePercent,
            },
            options.signal,
          )
        : engine.calculateMultiChoiceRoutes({
            sourcePoint: source,
            destinationPoint: destination,
            mode,
            profile: objective,
            customWeights: settings.weights,
            algorithm,
            onlyRequestedProfile: true,
          }),
    profile,
    progress,
    options.signal,
  );
  cancelled();
  const choices = result.choices.map((terrain) => ({
    terrain,
    points: terrain.routeCoordinates.map(([latitude, longitude]) => ({
      latitude,
      longitude,
      elevation:
        dem.getElevationAtPoint({ latitude, longitude }).elevationMeters ??
        undefined,
    })),
    route: engine.toRealRouteResult(
      terrain,
      result.choices,
      "Start",
      "Destination",
      source,
      destination,
    ),
  }));
  const resolution = dem.getDataset().resolutionMeters;
  const dataSummary = `${bundledPaths ? "© OpenStreetMap contributors · Dec 2026 · access unverified · " : ""}${dem.getMetadata().dataset} · ${Math.round(resolution)} m grid${workspace.overlaySource ? ` · ${workspace.overlaySource}` : " · land cover unavailable"}`;
  for (const item of choices) {
    item.route.warnings = [
      ...(item.route.warnings ?? []),
      `Routing grid resolution: ${Math.round(resolution)} m. Copernicus is a surface model and includes tree canopy; small obstacles and legal access are not resolved.`,
      ...(workspace.overlaySource ? [workspace.overlaySource] : []),
    ];
  }
  return {
    choices,
    checks: result.checks,
    distinctPaths: result.distinctPaths,
    dataSummary,
  };
}

export function navigationForHike(hike: Hike): RealRouteResult | undefined {
  if (hike.navigation) return hike.navigation;
  if (hike.points.length < 2) return undefined;
  // Separate GPX segments have unknown connections and must not become navigation legs.
  if ((hike.segmentStarts?.length ?? 1) > 1) return undefined;
  const stats = trackStats(hike.points);
  const coordinates: [number, number][] = hike.points.map((p) => [
    p.latitude,
    p.longitude,
  ]);
  const minutes = Math.max(1, (stats.distance / 4000) * 60 + stats.ascent / 10);
  return {
    success: true,
    status: "success",
    message: "Following saved GPX geometry",
    totalDistanceMeters: stats.distance,
    totalDistanceKm: stats.distance / 1000,
    estimatedDurationMinutes: minutes,
    mode: "trekking",
    routeCoordinates: coordinates,
    steps: buildOffTrailInstructions(coordinates, minutes * 60, hike.name),
    summary: hike.name,
    sourcePoint: hike.points[0],
    destinationPoint: hike.points.at(-1)!,
    sourceName: "Start",
    destinationName: hike.name,
    routeSource: "trail",
  };
}
