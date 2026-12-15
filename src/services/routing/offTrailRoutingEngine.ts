import { DemService } from "../dem/demService";
import { polylineDistanceMeters } from "../gis/polyline";
import {
  LatLngPoint,
  MultiRoutePlanningResult,
  RouteProfileType,
  TerrainRouteChoice,
  TerrainTransportationMode,
  RealRouteStep,
} from "../../types/trail";
import {
  DEFAULT_WEIGHT_PROFILES,
  TerrainRoutingWeights,
} from "./terrainRoutingEngine";

export interface TerrainCellOverlay {
  row: number;
  col: number;
  blocked?: boolean;
  /** Relative traversal resistance: grass 1, forest 2, scree 3, etc. */
  landCoverMultiplier?: number;
  /** Additional non-negative cost supplied by a hazard/closure feed. */
  hazardPenalty?: number;
  confidence?: number;
  landCoverClass?: number;
}

export interface OffTrailRoutingRequest {
  sourcePoint: LatLngPoint;
  destinationPoint: LatLngPoint;
  sourceName: string;
  destinationName: string;
  mode: TerrainTransportationMode;
  profile?: RouteProfileType;
  customWeights?: TerrainRoutingWeights;
  maximumSlopePercent: number;
  algorithm?: "A*" | "Dijkstra";
}

interface QueueEntry {
  index: number;
  priority: number;
}
interface EdgeMetrics {
  distance: number;
  ascent: number;
  descent: number;
  grade: number;
  seconds: number;
  cost: number;
}

class MinHeap {
  private values: QueueEntry[] = [];
  get size() {
    return this.values.length;
  }
  push(value: QueueEntry) {
    this.values.push(value);
    let i = this.values.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.values[parent].priority <= value.priority) break;
      this.values[i] = this.values[parent];
      i = parent;
    }
    this.values[i] = value;
  }
  pop(): QueueEntry | undefined {
    const root = this.values[0];
    const last = this.values.pop();
    if (!root || !last || this.values.length === 0) return root;
    let i = 0;
    while (true) {
      const left = i * 2 + 1,
        right = left + 1;
      if (left >= this.values.length) break;
      const child =
        right < this.values.length &&
        this.values[right].priority < this.values[left].priority
          ? right
          : left;
      if (this.values[child].priority >= last.priority) break;
      this.values[i] = this.values[child];
      i = child;
    }
    this.values[i] = last;
    return root;
  }
}

const DIRECTIONS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
] as const;

const bearingDegrees = (a: [number, number], b: [number, number]) => {
  const lat1 = (a[0] * Math.PI) / 180,
    lat2 = (b[0] * Math.PI) / 180,
    dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2),
    x =
      Math.cos(lat1) * Math.sin(lat2) -
      Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};
const signedTurn = (from: number, to: number) =>
  ((to - from + 540) % 360) - 180;
const directionName = (bearing: number) =>
  [
    "north",
    "northeast",
    "east",
    "southeast",
    "south",
    "southwest",
    "west",
    "northwest",
  ][Math.round(bearing / 45) % 8];
const spokenDistance = (meters: number) =>
  meters < 1000
    ? `${Math.max(1, Math.round(meters))} m`
    : `${(meters / 1000).toFixed(1)} km`;

export function buildOffTrailInstructions(
  route: [number, number][],
  totalSeconds: number,
  destinationName: string,
): RealRouteStep[] {
  if (route.length < 2) return [];
  const sections: {
    start: number;
    end: number;
    bearing: number;
    distance: number;
  }[] = [];
  let start = 0,
    bearing = bearingDegrees(route[0], route[1]),
    distance = 0;
  for (let i = 1; i < route.length; i++) {
    const segmentBearing = bearingDegrees(route[i - 1], route[i]);
    if (
      i > 1 &&
      Math.abs(signedTurn(bearing, segmentBearing)) >= 28 &&
      distance >= 20
    ) {
      sections.push({ start, end: i - 1, bearing, distance });
      start = i - 1;
      bearing = segmentBearing;
      distance = 0;
    }
    distance += polylineDistanceMeters([route[i - 1], route[i]]);
  }
  sections.push({ start, end: route.length - 1, bearing, distance });
  const steps: RealRouteStep[] = sections.map((section, index) => {
    const turn = index
      ? signedTurn(sections[index - 1].bearing, section.bearing)
      : 0;
    const action =
      index === 0
        ? `Head ${directionName(section.bearing)}`
        : Math.abs(turn) < 15
          ? `Continue ${directionName(section.bearing)}`
          : Math.abs(turn) < 55
            ? `Bear ${turn > 0 ? "right" : "left"} toward ${directionName(section.bearing)}`
            : `Turn ${turn > 0 ? "right" : "left"} toward ${directionName(section.bearing)}`;
    return {
      index: index + 1,
      instruction: `${action} across the terrain for ${spokenDistance(section.distance)}`,
      maneuverType: index === 0 ? "depart" : "turn",
      maneuverModifier: index === 0 ? undefined : turn > 0 ? "right" : "left",
      name: `${directionName(section.bearing).toUpperCase()} terrain leg`,
      distanceMeters: section.distance,
      durationSeconds: Math.max(
        1,
        Math.round(
          (totalSeconds * section.distance) /
            Math.max(1, polylineDistanceMeters(route)),
        ),
      ),
      location: {
        latitude: route[section.end][0],
        longitude: route[section.end][1],
      },
    };
  });
  steps.push({
    index: steps.length + 1,
    instruction: `Arrive at ${destinationName}`,
    maneuverType: "arrive",
    name: destinationName,
    distanceMeters: 0,
    durationSeconds: 0,
    location: { latitude: route.at(-1)![0], longitude: route.at(-1)![1] },
  });
  return steps;
}

export class OffTrailRoutingEngine {
  private overlay = new Map<number, TerrainCellOverlay>();
  private rows: number;
  private cols: number;
  private elevations: readonly number[][];
  private noData: number;
  private distances = new Map<number, number>();

  constructor(
    private dem: DemService,
    overlays: TerrainCellOverlay[] = [],
  ) {
    const dataset = dem.getDataset();
    this.rows = dataset.dimensions.rows;
    this.cols = dataset.dimensions.cols;
    this.elevations = dataset.elevations;
    this.noData = dataset.nodataValue;
    for (const item of overlays) {
      if (
        (item.landCoverMultiplier !== undefined &&
          (!Number.isFinite(item.landCoverMultiplier) ||
            item.landCoverMultiplier < 1)) ||
        (item.hazardPenalty !== undefined &&
          (!Number.isFinite(item.hazardPenalty) || item.hazardPenalty < 0)) ||
        (item.confidence !== undefined &&
          (!Number.isFinite(item.confidence) ||
            item.confidence < 0 ||
            item.confidence > 1))
      )
        throw new Error("Invalid terrain overlay costs.");
      if (
        item.row >= 0 &&
        item.col >= 0 &&
        item.row < this.rows &&
        item.col < this.cols
      ) {
        this.overlay.set(this.index(item.row, item.col), item);
      }
    }
  }

  private index(row: number, col: number) {
    return row * this.cols + col;
  }
  private cell(index: number) {
    return { row: Math.floor(index / this.cols), col: index % this.cols };
  }
  private validCell(row: number, col: number) {
    if (row < 0 || col < 0 || row >= this.rows || col >= this.cols)
      return false;
    const elevation = this.elevations[row][col];
    const overlay = this.overlay.get(this.index(row, col));
    return (
      Number.isFinite(elevation) &&
      elevation !== this.noData &&
      !overlay?.blocked
    );
  }

  private nearestValidCell(point: LatLngPoint) {
    const seed = this.dem.coordinateToGridCell(point);
    if (!seed || !this.validCell(seed.row, seed.col)) return null;
    const coordinate = this.dem.gridCellToCoordinate(seed.row, seed.col);
    return {
      ...seed,
      distance: this.dem.calculateDistanceMeters(point, coordinate),
    };
  }

  private edgeMetrics(
    fromIndex: number,
    toIndex: number,
    request: OffTrailRoutingRequest,
    profile: RouteProfileType,
  ): EdgeMetrics | null {
    const from = this.cell(fromIndex),
      to = this.cell(toIndex);
    if (!this.validCell(to.row, to.col)) return null;
    const diagonal = from.row !== to.row && from.col !== to.col;
    if (
      diagonal &&
      (!this.validCell(from.row, to.col) || !this.validCell(to.row, from.col))
    )
      return null;
    const a = this.dem.gridCellToCoordinate(from.row, from.col);
    const b = this.dem.gridCellToCoordinate(to.row, to.col);
    const distanceKey =
      from.row * 9 + (to.row - from.row + 1) * 3 + (to.col - from.col + 1);
    let distance = this.distances.get(distanceKey);
    if (distance === undefined) {
      distance = this.dem.calculateDistanceMeters(a, b);
      this.distances.set(distanceKey, distance);
    }
    const delta =
      this.elevations[to.row][to.col] - this.elevations[from.row][from.col];
    const grade = distance > 0 ? Math.abs(delta / distance) * 100 : Infinity;
    const modeLimit =
      request.mode === "jeep" || request.mode === "motorcycle"
        ? Math.min(20, request.maximumSlopePercent)
        : request.mode === "mountainBike"
          ? Math.min(35, request.maximumSlopePercent)
          : request.maximumSlopePercent;
    if (!Number.isFinite(grade) || grade > modeLimit) return null;
    const ascent = Math.max(0, delta),
      descent = Math.max(0, -delta);
    const slope = delta / Math.max(1, distance);
    const speedKmh = Math.max(0.4, 6 * Math.exp(-3.5 * Math.abs(slope + 0.05)));
    const modeSpeed =
      request.mode === "trekking"
        ? speedKmh
        : request.mode === "mountainBike"
          ? Math.max(1, 12 * Math.exp(-Math.abs(slope) * 5))
          : request.mode === "motorcycle"
            ? Math.max(2, 18 * Math.exp(-Math.abs(slope) * 6))
            : Math.max(2, 12 * Math.exp(-Math.abs(slope) * 6));
    const overlay = this.overlay.get(toIndex);
    const resistance = overlay?.landCoverMultiplier ?? 1;
    const seconds = (distance / (modeSpeed / 3.6)) * resistance;
    const hazard = overlay?.hazardPenalty ?? 0;
    const uncertainty =
      overlay?.confidence === undefined
        ? 0.25
        : 1 - Math.max(0, Math.min(1, overlay.confidence));
    const weights =
      profile === "custom" && request.customWeights
        ? request.customWeights
        : (DEFAULT_WEIGHT_PROFILES[profile] ??
          DEFAULT_WEIGHT_PROFILES.balanced);
    let cost: number;
    if (profile === "shortest") cost = distance;
    else if (profile === "fastest") cost = seconds + hazard;
    else if (profile === "minimumAscent")
      cost = ascent * 1e9 + distance + hazard;
    else if (profile === "minimumSteepness")
      cost =
        distance *
          (1 + Math.pow(grade / Math.max(1, modeLimit), 4) * 100) *
          resistance +
        hazard;
    else {
      const easeMultiplier =
        profile === "easiest" ? 1.8 : profile === "vehicle" ? 1.35 : 1;
      cost =
        distance * weights.distanceWeight +
        ascent * weights.slopeAscentWeight * 8 * easeMultiplier +
        descent * weights.slopeDescentWeight * 3 * easeMultiplier +
        distance *
          Math.pow(grade / Math.max(1, modeLimit), 2) *
          weights.slopeAscentWeight *
          6 *
          easeMultiplier +
        distance * (resistance - 1) * weights.surfaceRoughnessWeight +
        distance * uncertainty * weights.surfaceRoughnessWeight +
        (request.mode === "jeep" || request.mode === "motorcycle"
          ? distance *
            Math.pow(grade / Math.max(1, modeLimit), 2) *
            weights.vehicleTrackGradeWeight *
            4
          : 0) +
        hazard;
    }
    return {
      distance,
      ascent,
      descent,
      grade,
      seconds,
      cost: Math.max(0.000001, cost),
    };
  }

  private heuristic(
    index: number,
    goal: number,
    profile: RouteProfileType,
    request: OffTrailRoutingRequest,
  ) {
    if (request.algorithm === "Dijkstra") return 0;
    const aCell = this.cell(index),
      bCell = this.cell(goal);
    const distance = this.dem.calculateDistanceMeters(
      this.dem.gridCellToCoordinate(aCell.row, aCell.col),
      this.dem.gridCellToCoordinate(bCell.row, bCell.col),
    );
    if (profile === "shortest") return distance;
    if (profile === "fastest")
      return (
        distance /
        ((request.mode === "trekking"
          ? 6
          : request.mode === "motorcycle"
            ? 18
            : 12) /
          3.6)
      );
    if (profile === "minimumAscent" || profile === "minimumSteepness") return 0;
    const weights =
      profile === "custom" && request.customWeights
        ? request.customWeights
        : (DEFAULT_WEIGHT_PROFILES[profile] ??
          DEFAULT_WEIGHT_PROFILES.balanced);
    return distance * weights.distanceWeight;
  }

  public calculateRoute(
    request: OffTrailRoutingRequest,
  ): MultiRoutePlanningResult {
    const profiles = [
      ...new Set<RouteProfileType>([
        request.profile ?? "balanced",
        "shortest",
        "minimumAscent",
      ]),
    ];
    const primary = this.calculateSingleRoute({
      ...request,
      profile: profiles[0],
    });
    if (!primary.success) return primary;
    const choices = [...primary.availableRoutes];
    const signatures = new Set(
      choices.map((choice) => choice.segmentIds.join(",")),
    );
    for (const profile of profiles.slice(1)) {
      const result = this.calculateSingleRoute({ ...request, profile });
      for (const choice of result.availableRoutes) {
        const signature = choice.segmentIds.join(",");
        if (!signatures.has(signature)) {
          signatures.add(signature);
          choices.push(choice);
        }
      }
    }
    return {
      ...primary,
      availableRoutes: choices,
      message: `Calculated ${choices.length} distinct terrain corridor${choices.length === 1 ? "" : "s"}.`,
    };
  }

  public calculateProfileRoute(
    request: OffTrailRoutingRequest,
  ): MultiRoutePlanningResult {
    return this.calculateSingleRoute(request);
  }
  public async calculateProfileRouteAsync(
    request: OffTrailRoutingRequest,
    signal?: AbortSignal,
  ): Promise<MultiRoutePlanningResult> {
    const search = this.searchSingleRoute(request);
    let step = search.next();
    while (!step.done) {
      if (signal?.aborted) throw new Error("Route calculation cancelled.");
      await new Promise((resolve) => setTimeout(resolve, 0));
      step = search.next();
    }
    return step.value;
  }
  private calculateSingleRoute(
    request: OffTrailRoutingRequest,
  ): MultiRoutePlanningResult {
    const search = this.searchSingleRoute(request);
    let step = search.next();
    while (!step.done) step = search.next();
    return step.value;
  }
  private *searchSingleRoute(
    request: OffTrailRoutingRequest,
  ): Generator<void, MultiRoutePlanningResult, void> {
    const failure = (
      status: MultiRoutePlanningResult["status"],
      message: string,
    ): MultiRoutePlanningResult => ({
      success: false,
      status,
      message,
      selectedMode: request.mode,
      availableRoutes: [],
      activeRouteIndex: 0,
      sourcePoint: request.sourcePoint,
      destinationPoint: request.destinationPoint,
      sourceName: request.sourceName,
      destinationName: request.destinationName,
    });
    if (
      request.customWeights &&
      (Object.values(request.customWeights).length !== 5 ||
        Object.values(request.customWeights).some(
          (v) => !Number.isFinite(v) || v < 0 || v > 10,
        ) ||
        Object.values(request.customWeights).every((v) => v === 0))
    )
      return failure(
        "validation_error",
        "Terrain weights must be 0–10 with at least one positive value.",
      );
    if (
      !Number.isFinite(request.maximumSlopePercent) ||
      request.maximumSlopePercent < 5 ||
      request.maximumSlopePercent > 80
    )
      return failure(
        "validation_error",
        "Maximum off-trail slope must be between 5% and 80%.",
      );
    const start = this.nearestValidCell(request.sourcePoint),
      goal = this.nearestValidCell(request.destinationPoint);
    if (!start || !goal)
      return failure(
        "out_of_bounds",
        "Both points require valid elevation coverage. Import a WGS84 DEM covering the complete area.",
      );
    const profile: RouteProfileType =
      request.profile && request.profile !== "vehicle"
        ? request.profile
        : (request.profile ?? "balanced");
    const startIndex = this.index(start.row, start.col),
      goalIndex = this.index(goal.row, goal.col);
    if (startIndex === goalIndex)
      return failure(
        "validation_error",
        "Start and destination resolve to the same terrain cell. Select points farther apart or import a finer DEM.",
      );
    const count = this.rows * this.cols;
    const g = new Float64Array(count);
    g.fill(Infinity);
    const maximumGrades = new Float64Array(count);
    maximumGrades.fill(Infinity);
    maximumGrades[startIndex] = 0;
    const traveledDistances = new Float64Array(count);
    traveledDistances.fill(Infinity);
    traveledDistances[startIndex] = 0;
    const previous = new Int32Array(count);
    previous.fill(-1);
    const closed = new Uint8Array(count);
    const heap = new MinHeap();
    g[startIndex] = 0;
    heap.push({
      index: startIndex,
      priority: this.heuristic(startIndex, goalIndex, profile, request),
    });
    let evaluated = 0,
      queueOperations = 1;
    const started = performance.now();
    while (heap.size) {
      const current = heap.pop()!;
      if (
        (evaluated & 255) === 0 &&
        (evaluated > 350000 || performance.now() - started > 20000)
      )
        return failure(
          "validation_error",
          "Terrain search is too large for this device. Crop the DEM or choose closer endpoints.",
        );
      if (closed[current.index]) continue;
      closed[current.index] = 1;
      evaluated++;
      if ((evaluated & 511) === 0) yield;
      if (current.index === goalIndex) break;
      const { row, col } = this.cell(current.index);
      for (const [dr, dc] of DIRECTIONS) {
        const nr = row + dr,
          nc = col + dc;
        if (!this.validCell(nr, nc)) continue;
        const next = this.index(nr, nc);
        if (closed[next]) continue;
        const edge = this.edgeMetrics(current.index, next, request, profile);
        if (!edge) continue;
        let tentative = g[current.index] + edge.cost;
        if (profile === "minimumSteepness") {
          const candidateGrade = Math.max(
              maximumGrades[current.index],
              edge.grade,
            ),
            candidateDistance =
              traveledDistances[current.index] + edge.distance;
          const better =
            candidateGrade < maximumGrades[next] - 1e-9 ||
            (Math.abs(candidateGrade - maximumGrades[next]) <= 1e-9 &&
              candidateDistance < traveledDistances[next]);
          if (!better) continue;
          maximumGrades[next] = candidateGrade;
          traveledDistances[next] = candidateDistance;
          tentative = candidateGrade * 1e9 + candidateDistance;
        } else if (tentative >= g[next]) continue;
        g[next] = tentative;
        previous[next] = current.index;
        heap.push({
          index: next,
          priority:
            tentative + this.heuristic(next, goalIndex, profile, request),
        });
        queueOperations++;
      }
    }
    if (previous[goalIndex] < 0)
      return failure(
        "no_route",
        "No traversable terrain corridor exists within the selected slope limit and DEM coverage.",
      );
    const indexes: number[] = [];
    for (let at = goalIndex; at >= 0; at = previous[at]) {
      indexes.push(at);
      if (at === startIndex) break;
    }
    indexes.reverse();
    const gridCoordinates = indexes.map((index) => {
      const c = this.cell(index);
      return this.dem.gridCellToCoordinate(c.row, c.col);
    });
    const routeCoordinates: [number, number][] = gridCoordinates.map((p) => [
      p.latitude,
      p.longitude,
    ]);
    let gain = 0,
      loss = 0,
      maxGrade = 0,
      totalSeconds = 0;
    for (let i = 1; i < indexes.length; i++) {
      const edge = this.edgeMetrics(
        indexes[i - 1],
        indexes[i],
        request,
        profile,
      )!;
      gain += edge.ascent;
      loss += edge.descent;
      maxGrade = Math.max(maxGrade, edge.grade);
      totalSeconds += edge.seconds;
    }
    const elevations = indexes.map((i) => {
      const c = this.cell(i);
      return this.elevations[c.row][c.col];
    });
    const minElevation = elevations.reduce(
        (min, value) => Math.min(min, value),
        Infinity,
      ),
      maxElevation = elevations.reduce(
        (max, value) => Math.max(max, value),
        -Infinity,
      );
    const distance = polylineDistanceMeters(routeCoordinates);
    const labels: Record<string, [string, string]> = {
      shortest: [
        "Off-trail shortest",
        "Minimizes distance across traversable DEM cells",
      ],
      fastest: ["Off-trail fastest", "Minimizes modeled hiking time"],
      minimumAscent: [
        "Off-trail minimum ascent",
        "Minimizes accumulated climbing",
      ],
      minimumSteepness: [
        "Off-trail minimum steepness",
        "Strongly avoids steep terrain",
      ],
      balanced: [
        "Off-trail balanced",
        "Balances distance, climb and steepness",
      ],
      easiest: [
        "Off-trail easiest",
        "Strongly penalizes climbing and steep terrain",
      ],
      custom: ["Off-trail custom", "Uses the saved terrain weights"],
      vehicle: ["Off-trail vehicle", "Uses vehicle grade restrictions"],
    };
    const [profileLabel, profileDescription] =
      labels[profile] ?? labels.balanced;
    const warnings = [
      "Algorithmically generated off-trail corridor; it is not a verified trail.",
      ...(profile === "shortest"
        ? [
            "Shortest minimizes distance within blocked-cell and slope limits; it does not optimize soft forest or hazard preferences.",
          ]
        : []),
      `Endpoints snap to DEM cell centers (start ${Math.round(start.distance)} m, finish ${Math.round(goal.distance)} m); access to these centers is unverified.`,
      `Elevation cost surface: ${this.dem.getMetadata().dataset}.`,
      this.overlay.size
        ? "Imported terrain overlays affect this corridor; verify their source, age, and coverage before field use."
        : "No land-cover, closure, or hazard overlays are active. Import reviewed regional data before field use.",
      `Cells steeper than ${request.maximumSlopePercent}% or without elevation were excluded.`,
    ];
    if (request.mode !== "trekking")
      warnings.push(
        "Modeled terrain costs do not verify bicycle or motor vehicle access. Use mapped trails or roads for access-aware routing.",
      );
    if (maxGrade >= request.maximumSlopePercent * 0.85)
      warnings.push("Route approaches the configured maximum slope.");
    const choice: TerrainRouteChoice = {
      id: `OFFTRAIL-${profile.toUpperCase()}`,
      profileType: profile,
      profileLabel,
      profileDescription,
      mode: request.mode,
      totalDistanceMeters: distance,
      totalDistanceKm: Number((distance / 1000).toFixed(2)),
      totalOptimizationCost:
        profile === "minimumAscent"
          ? gain
          : profile === "minimumSteepness"
            ? maxGrade
            : g[goalIndex],
      optimizationCostUnit:
        profile === "fastest"
          ? "seconds"
          : profile === "minimumAscent"
            ? "ascent_meters"
            : profile === "minimumSteepness"
              ? "max_grade_percent"
              : profile === "shortest"
                ? "meters"
                : "weighted_meters",
      estimatedDurationMinutes: Math.max(1, Math.round(totalSeconds / 60)),
      elevationGainMeters: Math.round(gain),
      elevationLossMeters: Math.round(loss),
      minElevationMeters: Math.round(minElevation),
      maxElevationMeters: Math.round(maxElevation),
      averageSlopePercent: Number(
        (((gain + loss) / Math.max(1, distance)) * 100).toFixed(1),
      ),
      maxSlopePercent: Number(maxGrade.toFixed(1)),
      difficultyClassification:
        maxGrade >= 40
          ? "Alpine Technical"
          : maxGrade >= 25
            ? "Strenuous"
            : maxGrade >= 12
              ? "Moderate"
              : "Easy",
      difficultyExplanation: `Unverified terrain corridor with a maximum sampled grade of ${maxGrade.toFixed(1)}%.`,
      surfaceBreakdown: {
        trailPercent: 0,
        trackPercent: 0,
        pavedPercent: 0,
        roughPercent: 100,
      },
      warnings,
      routeCoordinates,
      steps: buildOffTrailInstructions(
        routeCoordinates,
        totalSeconds,
        request.destinationName,
      ),
      segmentIds: indexes.map((i) => `terrain-cell-${i}`),
      isVehicleAccessible: false,
      snappedSourcePoint: this.dem.gridCellToCoordinate(start.row, start.col),
      snappedDestinationPoint: this.dem.gridCellToCoordinate(
        goal.row,
        goal.col,
      ),
      sourceSnapDistanceMeters: start.distance,
      destinationSnapDistanceMeters: goal.distance,
    };
    const forestCells = indexes.filter(
      (i) => this.overlay.get(i)?.landCoverClass === 10,
    ).length;
    if (
      [...this.overlay.values()].some(
        (cell) => cell.landCoverClass !== undefined,
      )
    )
      choice.forestPercent = Math.round((forestCells / indexes.length) * 100);
    const metadata = this.dem.getMetadata();
    return {
      success: true,
      status: "success",
      message: `Calculated an off-trail least-cost corridor across ${evaluated} terrain cells.`,
      selectedMode: request.mode,
      availableRoutes: [choice],
      activeRouteIndex: 0,
      sourcePoint: request.sourcePoint,
      destinationPoint: request.destinationPoint,
      sourceName: request.sourceName,
      destinationName: request.destinationName,
      snappedSourcePoint: choice.snappedSourcePoint,
      snappedDestinationPoint: choice.snappedDestinationPoint,
      sourceSnapDistanceMeters: start.distance,
      destinationSnapDistanceMeters: goal.distance,
      coverageInfo: {
        areaName: metadata.studyAreaName,
        region: "DEM cost surface",
        bounds: metadata.bounds,
      },
      datasetInfo: {
        dem: metadata.dataset,
        trailNetwork: "None — off-trail raster",
      },
      searchStatistics: {
        executionTimeMs: performance.now() - started,
        nodesEvaluated: evaluated,
        queueOperations,
      },
    } as MultiRoutePlanningResult & { searchStatistics: unknown };
  }
}
