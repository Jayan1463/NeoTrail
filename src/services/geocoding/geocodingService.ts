/**
 * TRAILGUARD Android: Place Search & Reverse Geocoding Service
 *
 * Provides worldwide geocoding with autocomplete results via Photon & Nominatim (OSM),
 * plus Android native reverse-geocoding for tapped coordinates anywhere on the globe.
 */

import * as Location from "expo-location";
import { GeocodingResult, LatLngPoint } from "../../types/trail";

export function formatCoordinates(lat: number, lng: number): string {
  const latCard = lat >= 0 ? "N" : "S";
  const lngCard = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}° ${latCard}, ${Math.abs(lng).toFixed(4)}° ${lngCard}`;
}

/**
 * Searches places globally using Photon API (OpenStreetMap-based, fast, no API key required),
 * with fallback to OpenStreetMap Nominatim.
 */
export async function searchGlobalPlaces(
  query: string,
  limit = 6,
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // 1. Try Photon API (Komoot / OSM)
  try {
    const encoded = encodeURIComponent(trimmed);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encoded}&limit=${limit}`,
      {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
        },
      },
    );
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.features) && data.features.length > 0) {
        return data.features.map((feat: any, idx: number) => {
          const props = feat.properties || {};
          const [lon, lat] = feat.geometry?.coordinates || [0, 0];

          const parts: string[] = [];
          if (props.street)
            parts.push(
              props.housenumber
                ? `${props.housenumber} ${props.street}`
                : props.street,
            );
          if (props.city || props.town || props.village)
            parts.push(props.city || props.town || props.village);
          if (props.state) parts.push(props.state);
          if (props.country) parts.push(props.country);

          const title = props.name || parts[0] || "Unknown Place";
          const description = parts.join(", ") || formatCoordinates(lat, lon);

          return {
            id: `photon_${props.osm_id || idx}_${lat}_${lon}`,
            name: title,
            latitude: lat,
            longitude: lon,
            description,
            type: props.osm_value || props.type || "place",
            isTrailNode: false,
          };
        });
      }
    }
  } catch {
    // Fall back to Nominatim
  }

  // 2. Fallback to OpenStreetMap Nominatim
  try {
    const encoded = encodeURIComponent(trimmed);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=${limit}&addressdetails=1`,
      {
        signal: controller.signal,
        headers: {
          "User-Agent": "TRAILGUARD-Android-Navigation/1.0",
          Accept: "application/json",
        },
      },
    );
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.map((item: any, idx: number) => ({
          id: `osm_${item.osm_id || idx}`,
          name: item.display_name.split(",")[0],
          latitude: parseFloat(item.lat),
          longitude: parseFloat(item.lon),
          description: item.display_name,
          type: item.type || "place",
          isTrailNode: false,
        }));
      }
    }
  } catch {
    // Both failed
  }

  return [];
}

/**
 * Reverse geocodes coordinates to a readable physical address or place name.
 * Uses native device Geocoder when available, falling back to OSM Nominatim.
 */
export async function reverseGeocodePoint(point: LatLngPoint): Promise<string> {
  const coordString = formatCoordinates(point.latitude, point.longitude);

  // 1. Try Expo native reverseGeocodeAsync
  try {
    const results = await Location.reverseGeocodeAsync({
      latitude: point.latitude,
      longitude: point.longitude,
    });

    if (results && results.length > 0) {
      const addr = results[0];
      const components: string[] = [];
      if (addr.name && addr.name !== addr.street) components.push(addr.name);
      if (addr.street)
        components.push(
          addr.streetNumber
            ? `${addr.streetNumber} ${addr.street}`
            : addr.street,
        );
      if (addr.city) components.push(addr.city);
      if (addr.region) components.push(addr.region);
      if (addr.country) components.push(addr.country);

      if (components.length > 0) {
        return components.slice(0, 3).join(", ");
      }
    }
  } catch {
    // Fall back to web/online reverse geocoder
  }

  // 2. Fallback to Nominatim online reverse geocoding
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${point.latitude}&lon=${point.longitude}&format=json`,
      {
        signal: controller.signal,
        headers: {
          "User-Agent": "TRAILGUARD-Android-Navigation/1.0",
          Accept: "application/json",
        },
      },
    );
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (data && data.display_name) {
        const parts = data.display_name.split(", ");
        return parts.slice(0, 3).join(", ");
      }
    }
  } catch {
    // Ignore fallback failure
  }

  return coordString;
}

export const geocodingService = {
  searchGlobalPlaces,
  reverseGeocodePoint,
  formatCoordinates,
};
