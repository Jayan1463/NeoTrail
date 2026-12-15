/**
 * TRAILGUARD Android: Real Routing Service
 *
 * Interacts with the real Open Source Routing Machine (OSRM) engine.
 * Calculates genuine road, pedestrian, and cycling routes worldwide with
 * road-snapping, polyline geometry, and turn-by-turn navigation steps.
 * NEVER draws straight lines or invents distances.
 */

import {
  LatLngPoint,
  RealRouteResult,
  RealRouteStep,
  TravelMode,
} from "../../types/trail";

const OSRM_BASE_URL = "https://routing.openstreetmap.de";

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(totalSeconds: number): string {
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  if (remainingMinutes === 0) {
    return `${hours} hr`;
  }
  return `${hours} hr ${remainingMinutes} min`;
}

export function buildInstructionText(step: {
  maneuver: { type?: string; modifier?: string };
  name?: string;
  distance?: number;
}): string {
  const name =
    step.name && step.name.trim().length > 0 ? step.name.trim() : "road";
  const type = step.maneuver.type || "turn";
  const modifier = step.maneuver.modifier
    ? step.maneuver.modifier.replace("-", " ")
    : "";

  switch (type) {
    case "depart":
      return modifier ? `Head ${modifier} on ${name}` : `Head along ${name}`;
    case "arrive":
      return "Arrive at your destination";
    case "turn":
      return modifier ? `Turn ${modifier} onto ${name}` : `Turn onto ${name}`;
    case "new name":
      return `Continue onto ${name}`;
    case "continue":
      return modifier
        ? `Continue ${modifier} on ${name}`
        : `Continue on ${name}`;
    case "merge":
      return modifier ? `Merge ${modifier} onto ${name}` : `Merge onto ${name}`;
    case "fork":
      return modifier
        ? `Take the ${modifier} fork onto ${name}`
        : `Take the fork onto ${name}`;
    case "on ramp":
    case "off ramp":
      return modifier
        ? `Take ramp ${modifier} onto ${name}`
        : `Take ramp onto ${name}`;
    case "end of road":
      return modifier
        ? `Turn ${modifier} at the end of the road onto ${name}`
        : `Turn onto ${name}`;
    case "roundabout":
    case "rotary":
      return modifier
        ? `At the roundabout, take ${modifier} onto ${name}`
        : `Enter roundabout toward ${name}`;
    default:
      return modifier ? `Turn ${modifier} on ${name}` : `Proceed on ${name}`;
  }
}

export interface CalculateRouteOptions {
  sourcePoint: LatLngPoint;
  destinationPoint: LatLngPoint;
  sourceName?: string;
  destinationName?: string;
  mode?: TravelMode;
  customServerUrl?: string;
}

/**
 * Calculates a genuine route using OSRM engine.
 */
export async function calculateRealRoute(
  options: CalculateRouteOptions,
): Promise<RealRouteResult> {
  const {
    sourcePoint,
    destinationPoint,
    sourceName = "Starting Point",
    destinationName = "Destination",
    mode = "driving",
    customServerUrl,
  } = options;

  // Validation
  if (
    !sourcePoint ||
    !destinationPoint ||
    !Number.isFinite(sourcePoint.latitude) ||
    Math.abs(sourcePoint.latitude) > 90 ||
    !Number.isFinite(sourcePoint.longitude) ||
    Math.abs(sourcePoint.longitude) > 180 ||
    !Number.isFinite(destinationPoint.latitude) ||
    Math.abs(destinationPoint.latitude) > 90 ||
    !Number.isFinite(destinationPoint.longitude) ||
    Math.abs(destinationPoint.longitude) > 180
  ) {
    return {
      success: false,
      status: "invalid_request",
      message: "Invalid coordinates provided for route calculation.",
      totalDistanceMeters: 0,
      totalDistanceKm: 0,
      estimatedDurationMinutes: 0,
      mode,
      routeCoordinates: [],
      steps: [],
      summary: "",
      sourcePoint,
      destinationPoint,
      sourceName,
      destinationName,
    };
  }

  // Each OSRM deployment has a fixed travel profile. Select the corresponding server.
  const profile = customServerUrl
    ? mode === "foot"
      ? "foot"
      : mode === "bike"
        ? "bike"
        : "driving"
    : "driving";
  const instance =
    mode === "foot"
      ? "routed-foot"
      : mode === "bike"
        ? "routed-bike"
        : "routed-car";
  const baseUrl = customServerUrl || `${OSRM_BASE_URL}/${instance}/route/v1`;
  const coordsParam = `${sourcePoint.longitude},${sourcePoint.latitude};${destinationPoint.longitude},${destinationPoint.latitude}`;
  const url = `${baseUrl}/${profile}/${coordsParam}?overview=full&geometries=geojson&steps=true&annotations=distance,duration`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      if (response.status === 400 || response.status === 422) {
        return {
          success: false,
          status: "no_route",
          message:
            "Could not snap coordinates to a nearby road or navigable way.",
          totalDistanceMeters: 0,
          totalDistanceKm: 0,
          estimatedDurationMinutes: 0,
          mode,
          routeCoordinates: [],
          steps: [],
          summary: "",
          sourcePoint,
          destinationPoint,
          sourceName,
          destinationName,
        };
      }
      return {
        success: false,
        status: "network_error",
        message: `Routing server responded with HTTP status ${response.status}.`,
        totalDistanceMeters: 0,
        totalDistanceKm: 0,
        estimatedDurationMinutes: 0,
        mode,
        routeCoordinates: [],
        steps: [],
        summary: "",
        sourcePoint,
        destinationPoint,
        sourceName,
        destinationName,
      };
    }

    const data = await response.json();

    if (data.code === "NoRoute" || !data.routes || data.routes.length === 0) {
      return {
        success: false,
        status: "no_route",
        message:
          "No connected route found between these locations. The endpoints may be separated by water, restricted borders, or unroutable terrain.",
        totalDistanceMeters: 0,
        totalDistanceKm: 0,
        estimatedDurationMinutes: 0,
        mode,
        routeCoordinates: [],
        steps: [],
        summary: "",
        sourcePoint,
        destinationPoint,
        sourceName,
        destinationName,
      };
    }

    if (data.code !== "Ok") {
      return {
        success: false,
        status: "no_route",
        message: data.message || `Routing returned code: ${data.code}`,
        totalDistanceMeters: 0,
        totalDistanceKm: 0,
        estimatedDurationMinutes: 0,
        mode,
        routeCoordinates: [],
        steps: [],
        summary: "",
        sourcePoint,
        destinationPoint,
        sourceName,
        destinationName,
      };
    }

    const primaryRoute = data.routes[0];
    const rawCoordinates: [number, number][] =
      primaryRoute.geometry?.coordinates || [];

    // OSRM GeoJSON gives [longitude, latitude]. Convert to [latitude, longitude] for React Native MapView
    const routeCoordinates: [number, number][] = rawCoordinates.map(
      ([lng, lat]) => [lat, lng],
    );

    const totalDistanceMeters = primaryRoute.distance || 0;
    const totalDurationSeconds = primaryRoute.duration || 0;
    const totalDistanceKm = totalDistanceMeters / 1000;
    const estimatedDurationMinutes = Math.max(
      1,
      Math.round(totalDurationSeconds / 60),
    );

    // Parse navigation steps
    const rawSteps = primaryRoute.legs?.[0]?.steps || [];
    const steps: RealRouteStep[] = rawSteps.map((step: any, idx: number) => {
      const maneuver = step.maneuver || {};
      const [lng, lat] = maneuver.location || [0, 0];
      const instruction = buildInstructionText(step);

      return {
        index: idx,
        instruction,
        maneuverType: maneuver.type || "turn",
        maneuverModifier: maneuver.modifier || "",
        name: step.name || "",
        distanceMeters: step.distance || 0,
        durationSeconds: step.duration || 0,
        location: { latitude: lat, longitude: lng },
      };
    });

    const summary =
      primaryRoute.legs?.[0]?.summary ||
      primaryRoute.weight_name ||
      "Navigated route";

    return {
      success: true,
      status: "success",
      message: `Route calculated: ${formatDistance(totalDistanceMeters)} (${formatDuration(totalDurationSeconds)})`,
      totalDistanceMeters,
      totalDistanceKm,
      estimatedDurationMinutes,
      mode,
      routeCoordinates,
      steps,
      summary,
      sourcePoint,
      destinationPoint,
      sourceName,
      destinationName,
    };
  } catch (error: any) {
    clearTimeout(timeoutId);
    const isAbort = error.name === "AbortError";
    return {
      success: false,
      status: "network_error",
      message: isAbort
        ? "Route calculation timed out. Please check your internet connection and retry."
        : `Network connection error: ${error.message || "Unable to contact routing engine."}`,
      totalDistanceMeters: 0,
      totalDistanceKm: 0,
      estimatedDurationMinutes: 0,
      mode,
      routeCoordinates: [],
      steps: [],
      summary: "",
      sourcePoint,
      destinationPoint,
      sourceName,
      destinationName,
    };
  }
}

export const realRoutingService = {
  calculateRealRoute,
  formatDistance,
  formatDuration,
  buildInstructionText,
};
