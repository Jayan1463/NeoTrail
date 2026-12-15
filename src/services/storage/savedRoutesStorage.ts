import AsyncStorage from "@react-native-async-storage/async-storage";
import { RealRouteResult, RouteResult, SavedRoute } from "../../types/trail";

const STORAGE_KEY = "@trailguard_saved_routes_v1";

export const savedRoutesStorage = {
  /**
   * Retrieves all saved routes from local AsyncStorage
   */
  async getAll(): Promise<SavedRoute[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      if (!data) return [];
      const parsed: SavedRoute[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("Failed to load saved routes from AsyncStorage:", error);
      return [];
    }
  },

  /**
   * Saves a newly calculated route to local AsyncStorage
   */
  async save(route: RouteResult, customName?: string): Promise<SavedRoute> {
    if (!route.success || route.pathNodes.length === 0) {
      throw new Error("Cannot save an invalid or unsuccessful route.");
    }

    const startNode = route.pathNodes[0];
    const destinationNode = route.pathNodes[route.pathNodes.length - 1];

    const newSavedRoute: SavedRoute = {
      id: `route_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name:
        customName?.trim() || `${startNode.name} to ${destinationNode.name}`,
      startNodeId: startNode.id,
      startNodeName: startNode.name,
      destinationNodeId: destinationNode.id,
      destinationNodeName: destinationNode.name,
      totalDistanceMeters: route.totalDistanceMeters,
      totalDistanceKm: route.totalDistanceKm,
      estimatedDurationMinutes: route.estimatedDurationMinutes,
      algorithm: route.algorithm,
      createdAt: new Date().toISOString(),
      routeCoordinates: route.routeCoordinates,
      pathNodeIds: route.pathNodeIds,
      stepsCount: route.steps.length,
      sourceCoordinates: route.sourceSnap
        ? {
            latitude: route.sourceSnap.originalPoint.latitude,
            longitude: route.sourceSnap.originalPoint.longitude,
          }
        : { latitude: startNode.lat, longitude: startNode.lng },
      destinationCoordinates: route.destinationSnap
        ? {
            latitude: route.destinationSnap.originalPoint.latitude,
            longitude: route.destinationSnap.originalPoint.longitude,
          }
        : { latitude: destinationNode.lat, longitude: destinationNode.lng },
    };

    try {
      const existing = await this.getAll();
      const updated = [newSavedRoute, ...existing];
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return newSavedRoute;
    } catch (error) {
      console.error("Failed to save route to AsyncStorage:", error);
      throw new Error("Failed to persist route locally.");
    }
  },

  async saveRealRoute(
    route: RealRouteResult,
    customName?: string,
  ): Promise<SavedRoute> {
    if (!route.success || route.routeCoordinates.length < 2) {
      throw new Error("A complete calculated route is required.");
    }
    const saved: SavedRoute = {
      id: `route_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name:
        customName?.trim() || `${route.sourceName} to ${route.destinationName}`,
      startNodeId: "source",
      startNodeName: route.sourceName,
      destinationNodeId: "destination",
      destinationNodeName: route.destinationName,
      totalDistanceMeters: route.totalDistanceMeters,
      totalDistanceKm: route.totalDistanceKm,
      estimatedDurationMinutes: route.estimatedDurationMinutes,
      algorithm:
        route.routeSource === "offTrail"
          ? "Off-trail"
          : route.routeSource === "road"
            ? "OSRM"
            : "A*",
      mode: route.mode,
      navigationSteps: route.steps,
      createdAt: new Date().toISOString(),
      routeCoordinates: route.routeCoordinates,
      pathNodeIds: [],
      stepsCount: route.steps.length,
      sourceCoordinates: route.sourcePoint,
      destinationCoordinates: route.destinationPoint,
    };
    const existing = await this.getAll();
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([saved, ...existing]),
    );
    return saved;
  },

  /**
   * Deletes a saved route by ID
   */
  async delete(id: string): Promise<void> {
    try {
      const existing = await this.getAll();
      const updated = existing.filter((r) => r.id !== id);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (error) {
      console.error("Failed to delete saved route:", error);
      throw new Error("Failed to delete route.");
    }
  },

  /**
   * Clears all saved routes
   */
  async clearAll(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error("Failed to clear saved routes:", error);
      throw new Error("Failed to clear routes.");
    }
  },
};
