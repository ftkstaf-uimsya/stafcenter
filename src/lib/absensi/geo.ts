import type { AbsensiZona } from "@/types/absensi";

const EARTH_RADIUS_M = 6_371_000;
const toRadians = (deg: number) => (deg * Math.PI) / 180;

/** Jarak permukaan bumi (haversine) dalam meter. */
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

type ZoneShape = Pick<AbsensiZona, "latitude" | "longitude" | "radius_m" | "is_active">;

export interface ZoneMatch<Z extends ZoneShape = AbsensiZona> {
  zona: Z | null;
  distance: number;
  inside: boolean;
}

/** Zona aktif terdekat. Di dalam zona bila jaraknya tidak lebih dari radius zona itu. */
export function matchZone<Z extends ZoneShape>(zones: Z[], latitude: number, longitude: number): ZoneMatch<Z> {
  let best: ZoneMatch<Z> = { zona: null, distance: Number.POSITIVE_INFINITY, inside: false };
  for (const zona of zones) {
    if (!zona.is_active) continue;
    const distance = distanceMeters(latitude, longitude, zona.latitude, zona.longitude);
    const inside = distance <= zona.radius_m;
    // Zona yang memuat titik selalu menang atas zona lain yang lebih dekat tapi tidak memuatnya.
    if ((inside && !best.inside) || (inside === best.inside && distance < best.distance)) {
      best = { zona, distance, inside };
    }
  }
  return best;
}

export const isLatitude = (value: number) => Number.isFinite(value) && value >= -90 && value <= 90;
export const isLongitude = (value: number) => Number.isFinite(value) && value >= -180 && value <= 180;

export function googleMapsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${latitude},${longitude}`;
}
