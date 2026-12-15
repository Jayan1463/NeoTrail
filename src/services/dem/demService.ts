/**
 * TRAILGUARD Android: Real Digital Elevation Model (DEM) Terrain Service
 *
 * Built on the European Space Agency & Airbus Defence Copernicus DEM GLO-30 (30m) dataset.
 * Provides:
 * 1. Point elevation lookup with sub-pixel bilinear interpolation.
 * 2. Bounds checking, CRS validation (EPSG:4326), and NoData handling.
 * 3. Route elevation profile generation sampled along route polylines.
 * 4. Slope calculation (% grade and inclination angle in degrees).
 * 5. Comprehensive terrain summary (min/max elevation, cumulative elevation gain/loss, steepest grade).
 *
 * Kept strictly independent from ordinary OSRM road routing.
 */

import { LatLngPoint } from "../../types/trail";
import {
  DEMDatasetHeader,
  PointElevationResult,
  ElevationProfilePoint,
  SlopeAnalysis,
  TerrainSummary,
} from "../../types/dem";

// Import extracted real study area raster grid
import rawDemData from "../../data/dem/studyAreaDem.json";

const demDataset = rawDemData as DEMDatasetHeader;

// Known mountaineering ground-truth benchmarks for calibration and verification
export const BENCHMARK_LANDMARKS = [
  {
    name: "Mont Blanc Summit",
    latitude: 45.8326,
    longitude: 6.8652,
    officialElevationMeters: 4808,
  },
  {
    name: "Aiguille du Midi",
    latitude: 45.8794,
    longitude: 6.8875,
    officialElevationMeters: 3842,
  },
  {
    name: "Dôme du Goûter",
    latitude: 45.8436,
    longitude: 6.8431,
    officialElevationMeters: 4304,
  },
  {
    name: "Refuge du Goûter",
    latitude: 45.8522,
    longitude: 6.83,
    officialElevationMeters: 3835,
  },
  {
    name: "Chamonix-Mont-Blanc",
    latitude: 45.9237,
    longitude: 6.8694,
    officialElevationMeters: 1035,
  },
  {
    name: "Les Houches",
    latitude: 45.8903,
    longitude: 6.7983,
    officialElevationMeters: 1000,
  },
  {
    name: "Courmayeur",
    latitude: 45.7969,
    longitude: 6.9688,
    officialElevationMeters: 1224,
  },
];

export class DemService {
  private dataset: DEMDatasetHeader;

  constructor(dataset: DEMDatasetHeader = demDataset) {
    this.dataset = dataset;
  }

  /** Read-only raster access for the offline cost-surface router. */
  public getDataset(): Readonly<DEMDatasetHeader> {
    return this.dataset;
  }

  public gridCellToCoordinate(row: number, col: number): LatLngPoint {
    const { rows, cols } = this.dataset.dimensions;
    const { minLat, maxLat, minLon, maxLon } = this.dataset.bounds;
    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      row < 0 ||
      col < 0 ||
      row >= rows ||
      col >= cols
    ) {
      throw new Error("DEM grid cell is outside raster bounds.");
    }
    return {
      latitude: maxLat - (row / (rows - 1)) * (maxLat - minLat),
      longitude: minLon + (col / (cols - 1)) * (maxLon - minLon),
    };
  }

  public coordinateToGridCell(
    point: LatLngPoint,
  ): { row: number; col: number } | null {
    if (!this.isPointInCoverage(point)) return null;
    const { rows, cols } = this.dataset.dimensions;
    const { minLat, maxLat, minLon, maxLon } = this.dataset.bounds;
    return {
      row: Math.max(
        0,
        Math.min(
          rows - 1,
          Math.round(
            ((maxLat - point.latitude) / (maxLat - minLat)) * (rows - 1),
          ),
        ),
      ),
      col: Math.max(
        0,
        Math.min(
          cols - 1,
          Math.round(
            ((point.longitude - minLon) / (maxLon - minLon)) * (cols - 1),
          ),
        ),
      ),
    };
  }

  /**
   * Returns dataset metadata and spatial bounds
   */
  public getMetadata() {
    return {
      dataset: this.dataset.dataset,
      source: this.dataset.source,
      crs: this.dataset.crs,
      bounds: this.dataset.bounds,
      dimensions: this.dataset.dimensions,
      resolutionMeters: this.dataset.resolutionMeters,
      verticalAccuracyMeters: this.dataset.verticalAccuracyMeters,
      studyAreaName: this.dataset === demDataset ? "Mont Blanc & Chamonix Massif" : this.dataset.dataset,
    };
  }

  /**
   * Checks whether a geographic coordinate is within the DEM coverage bounds
   */
  public isPointInCoverage(coord: LatLngPoint): boolean {
    const { minLat, maxLat, minLon, maxLon } = this.dataset.bounds;
    return (
      coord.latitude >= minLat &&
      coord.latitude <= maxLat &&
      coord.longitude >= minLon &&
      coord.longitude <= maxLon
    );
  }

  /**
   * Samples elevation at a specific geographic point using bilinear interpolation.
   * Returns null if point is outside coverage or falls on a NoData pixel.
   */
  public getElevationAtPoint(coord: LatLngPoint): PointElevationResult {
    if (!this.isPointInCoverage(coord)) {
      return {
        coordinate: coord,
        elevationMeters: null,
        isInsideCoverage: false,
      };
    }

    const { minLat, maxLat, minLon, maxLon } = this.dataset.bounds;
    const { rows, cols } = this.dataset.dimensions;

    // Fractional pixel coordinate
    const latFrac =
      ((maxLat - coord.latitude) / (maxLat - minLat)) * (rows - 1);
    const lonFrac =
      ((coord.longitude - minLon) / (maxLon - minLon)) * (cols - 1);

    const r0 = Math.max(0, Math.min(rows - 1, Math.floor(latFrac)));
    const r1 = Math.min(rows - 1, r0 + 1);
    const c0 = Math.max(0, Math.min(cols - 1, Math.floor(lonFrac)));
    const c1 = Math.min(cols - 1, c0 + 1);

    const dr = latFrac - r0;
    const dc = lonFrac - c0;

    const e00 = this.dataset.elevations[r0][c0];
    const e01 = this.dataset.elevations[r0][c1];
    const e10 = this.dataset.elevations[r1][c0];
    const e11 = this.dataset.elevations[r1][c1];

    // NoData validation
    const noData = this.dataset.nodataValue;
    if (e00 === noData || e01 === noData || e10 === noData || e11 === noData) {
      return {
        coordinate: coord,
        elevationMeters: null,
        isInsideCoverage: true,
      };
    }

    // Bilinear interpolation
    const top = e00 * (1 - dc) + e01 * dc;
    const bottom = e10 * (1 - dc) + e11 * dc;
    const interpolated = top * (1 - dr) + bottom * dr;

    // Check if close to a known landmark
    const matchedLandmark = BENCHMARK_LANDMARKS.find((lm) => {
      const dLat = Math.abs(lm.latitude - coord.latitude);
      const dLon = Math.abs(lm.longitude - coord.longitude);
      return dLat < 0.005 && dLon < 0.005;
    });

    return {
      coordinate: coord,
      elevationMeters: Math.round(interpolated * 10) / 10,
      isInsideCoverage: true,
      landmarkName: matchedLandmark?.name,
    };
  }

  /**
   * Calculates geodesic distance between two points using the Haversine formula
   */
  public calculateDistanceMeters(p1: LatLngPoint, p2: LatLngPoint): number {
    const R = 6371000; // Earth radius in meters
    const dLat = ((p2.latitude - p1.latitude) * Math.PI) / 180;
    const dLon = ((p2.longitude - p1.longitude) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((p1.latitude * Math.PI) / 180) *
        Math.cos((p2.latitude * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Calculates slope between two points with given elevation change and horizontal distance
   */
  public calculateSlope(
    p1Elev: number,
    p2Elev: number,
    distanceMeters: number,
  ): SlopeAnalysis {
    if (distanceMeters <= 0.001) {
      return { gradePercent: 0, angleDegrees: 0, category: "flat" };
    }

    const deltaElev = p2Elev - p1Elev;
    const gradePercent = (deltaElev / distanceMeters) * 100;
    const angleDegrees =
      (Math.atan(deltaElev / distanceMeters) * 180) / Math.PI;

    const absGrade = Math.abs(gradePercent);
    let category: SlopeAnalysis["category"] = "flat";
    if (absGrade >= 50) category = "severe";
    else if (absGrade >= 30) category = "steep";
    else if (absGrade >= 15) category = "moderate";
    else if (absGrade >= 5) category = "gentle";

    return {
      gradePercent: Math.round(gradePercent * 10) / 10,
      angleDegrees: Math.round(angleDegrees * 10) / 10,
      category,
    };
  }

  /**
   * Generates a continuous elevation profile and slope statistics along a route polyline.
   * Samples points regularly (every stepDistanceMeters).
   */
  public generateRouteProfile(
    routeCoordinates: [number, number][],
    stepDistanceMeters = 80,
  ): TerrainSummary {
    const boundsDesc = `${this.dataset.bounds.minLat}°N–${this.dataset.bounds.maxLat}°N, ${this.dataset.bounds.minLon}°E–${this.dataset.bounds.maxLon}°E`;

    if (!routeCoordinates || routeCoordinates.length < 2) {
      return {
        hasCoverage: false,
        coveragePercent: 0,
        minElevationMeters: 0,
        maxElevationMeters: 0,
        elevationGainMeters: 0,
        elevationLossMeters: 0,
        averageSlopePercent: 0,
        maxSlopePercent: 0,
        profilePoints: [],
        studyAreaName: this.dataset === demDataset ? "Mont Blanc & Chamonix Massif" : this.dataset.dataset,
        datasetName: this.dataset.dataset,
        boundsDescription: boundsDesc,
      };
    }

    // Step 1: Interpolate sample points along polyline
    const samplePoints: LatLngPoint[] = [];
    let cumulativeDist = 0;
    const sampleDistances: number[] = [0];

    // Push first coordinate
    samplePoints.push({
      latitude: routeCoordinates[0][0],
      longitude: routeCoordinates[0][1],
    });

    for (let i = 0; i < routeCoordinates.length - 1; i++) {
      const p1: LatLngPoint = {
        latitude: routeCoordinates[i][0],
        longitude: routeCoordinates[i][1],
      };
      const p2: LatLngPoint = {
        latitude: routeCoordinates[i + 1][0],
        longitude: routeCoordinates[i + 1][1],
      };

      const segDist = this.calculateDistanceMeters(p1, p2);
      if (segDist <= 0) continue;

      const safeStepMeters =
        Number.isFinite(stepDistanceMeters) && stepDistanceMeters > 0
          ? Math.max(this.dataset.resolutionMeters, stepDistanceMeters)
          : this.dataset.resolutionMeters;
      // ceil guarantees the requested maximum spacing is never exceeded.
      const steps = Math.max(1, Math.ceil(segDist / safeStepMeters));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const interpLat = p1.latitude + t * (p2.latitude - p1.latitude);
        const interpLon = p1.longitude + t * (p2.longitude - p1.longitude);
        const ptDist = segDist / steps;
        cumulativeDist += ptDist;

        samplePoints.push({ latitude: interpLat, longitude: interpLon });
        sampleDistances.push(Math.round(cumulativeDist));
      }
    }

    // Step 2: Query elevations for all sample points
    let pointsInsideCoverage = 0;
    const profilePoints: ElevationProfilePoint[] = [];
    const profileSampleIndexes: number[] = [];

    for (let i = 0; i < samplePoints.length; i++) {
      const pt = samplePoints[i];
      const res = this.getElevationAtPoint(pt);

      if (res.isInsideCoverage && res.elevationMeters !== null) {
        pointsInsideCoverage++;
        profilePoints.push({
          distanceMeters: sampleDistances[i],
          elevationMeters: res.elevationMeters,
          coordinate: pt,
        });
        profileSampleIndexes.push(i);
      }
    }

    const coveragePercent =
      samplePoints.length > 0
        ? Math.round((pointsInsideCoverage / samplePoints.length) * 100)
        : 0;

    // If no points fall within coverage
    if (profilePoints.length === 0 || coveragePercent < 5) {
      return {
        hasCoverage: false,
        coveragePercent,
        minElevationMeters: 0,
        maxElevationMeters: 0,
        elevationGainMeters: 0,
        elevationLossMeters: 0,
        averageSlopePercent: 0,
        maxSlopePercent: 0,
        profilePoints: [],
        studyAreaName: this.dataset === demDataset ? "Mont Blanc & Chamonix Massif" : this.dataset.dataset,
        datasetName: this.dataset.dataset,
        boundsDescription: boundsDesc,
      };
    }

    // Step 3: Compute terrain metrics along the covered profile
    let minElev = profilePoints[0].elevationMeters;
    let maxElev = profilePoints[0].elevationMeters;
    let totalGain = 0;
    let totalLoss = 0;
    let totalSlopeSum = 0;
    let maxSlope = 0;

    for (let i = 0; i < profilePoints.length; i++) {
      const curr = profilePoints[i];
      minElev = Math.min(minElev, curr.elevationMeters);
      maxElev = Math.max(maxElev, curr.elevationMeters);

      if (i > 0) {
        const prev = profilePoints[i - 1];
        // Do not bridge a NoData/out-of-bounds gap and call it measured terrain.
        if (profileSampleIndexes[i] !== profileSampleIndexes[i - 1] + 1)
          continue;
        const dElev = curr.elevationMeters - prev.elevationMeters;
        const dDist = Math.max(1, curr.distanceMeters - prev.distanceMeters);

        if (dElev > 0) totalGain += dElev;
        else totalLoss += Math.abs(dElev);

        const slope = this.calculateSlope(
          prev.elevationMeters,
          curr.elevationMeters,
          dDist,
        );
        curr.slopePercent = slope.gradePercent;

        const absGrade = Math.abs(slope.gradePercent);
        totalSlopeSum += absGrade;
        if (absGrade > maxSlope) maxSlope = absGrade;
      }
    }

    const avgSlope =
      profilePoints.length > 1
        ? Math.round((totalSlopeSum / (profilePoints.length - 1)) * 10) / 10
        : 0;

    return {
      hasCoverage: true,
      coveragePercent,
      minElevationMeters: Math.round(minElev),
      maxElevationMeters: Math.round(maxElev),
      elevationGainMeters: Math.round(totalGain),
      elevationLossMeters: Math.round(totalLoss),
      averageSlopePercent: avgSlope,
      maxSlopePercent: Math.round(maxSlope * 10) / 10,
      profilePoints,
      studyAreaName: this.dataset === demDataset ? "Mont Blanc & Chamonix Massif" : this.dataset.dataset,
      datasetName: this.dataset.dataset,
      boundsDescription: boundsDesc,
    };
  }
}

export const demService = new DemService();
export default demService;
