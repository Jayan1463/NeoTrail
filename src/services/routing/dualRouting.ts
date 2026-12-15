import type {
  MultiRoutePlanningResult,
  RouteProfileType,
  SearchStatistics,
  TerrainRouteChoice,
} from "../../types/trail";
export const TERRAIN_PROFILES: RouteProfileType[] = [
  "balanced",
  "shortest",
  "easiest",
  "fastest",
  "minimumAscent",
  "minimumSteepness",
  "custom",
];
export type AlgorithmRun = {
  success: boolean;
  status: string;
  cost?: number;
  statistics?: SearchStatistics;
};
export type ProfileCheck = {
  profile: RouteProfileType;
  aStar: AlgorithmRun;
  dijkstra: AlgorithmRun;
  matched: boolean;
  message?: string;
};
export function matchingCosts(a: number, b: number) {
  return (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= Math.max(1e-6, Math.max(Math.abs(a), Math.abs(b)) * 1e-9)
  );
}
export async function calculateDualProfiles(
  run: (
    profile: RouteProfileType,
    algorithm: "A*" | "Dijkstra",
  ) => Promise<MultiRoutePlanningResult>,
  preferred: RouteProfileType,
  progress: (message: string) => void,
  signal?: AbortSignal,
) {
  const profiles = [...new Set([preferred, ...TERRAIN_PROFILES])],
    choices: TerrainRouteChoice[] = [],
    checks: ProfileCheck[] = [],
    paths = new Map<string, string>();
  for (const profile of profiles) {
    if (signal?.aborted) throw new Error("Route calculation cancelled.");
    progress(
      `Calculating ${profile.replace(/([A-Z])/g, " $1").toLowerCase()} · A* and Dijkstra (${checks.length + 1}/${profiles.length})…`,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    const a = await run(profile, "A*");
    if (signal?.aborted) throw new Error("Route calculation cancelled.");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const d = await run(profile, "Dijkstra");
    if (signal?.aborted) throw new Error("Route calculation cancelled.");
    const ac = a.availableRoutes.find((r) => r.profileType === profile),
      dc = d.availableRoutes.find((r) => r.profileType === profile);
    const matched = Boolean(
      ac &&
      dc &&
      a.success &&
      d.success &&
      matchingCosts(ac.totalOptimizationCost, dc.totalOptimizationCost),
    );
    const check: ProfileCheck = {
      profile,
      aStar: {
        success: a.success,
        status: a.status,
        cost: ac?.totalOptimizationCost,
        statistics: a.searchStatistics,
      },
      dijkstra: {
        success: d.success,
        status: d.status,
        cost: dc?.totalOptimizationCost,
        statistics: d.searchStatistics,
      },
      matched,
      message: !a.success ? a.message : !d.success ? d.message : undefined,
    };
    checks.push(check);
    if (ac && dc && !matched)
      throw new Error(
        `A* and Dijkstra disagree for ${profile}. This route was not accepted.`,
      );
    if (ac && matched) {
      const signature = ac.segmentIds.join("|"),
        samePathAs = paths.get(signature);
      if (!samePathAs) paths.set(signature, ac.profileLabel);
      choices.push({
        ...ac,
        samePathAs,
        algorithmCheck: {
          aStarCost: ac.totalOptimizationCost,
          dijkstraCost: dc!.totalOptimizationCost,
          matched: true,
          aStar: a.searchStatistics,
          dijkstra: d.searchStatistics,
        },
      });
    }
  }
  if (!choices.length)
    throw new Error(
      checks.find((c) => c.message)?.message ??
        "No traversable route was found by both algorithms.",
    );
  return { choices, checks, distinctPaths: paths.size };
}
