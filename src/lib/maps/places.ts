import "server-only";
import type { LatLng } from "./geo";

/**
 * Google Places API (New) Text Search for Find, ported from ../crm/api/_lib/places.js.
 * Server key only (GOOGLE_MAPS_SERVER_KEY, with "Places API (New)" allowed).
 *
 * Text Search returns at most 60 results per query (3 pages × 20). A whole town can have
 * more, so a search that fills all 60 splits its rectangle into 4 and searches each,
 * up to MAX_DEPTH levels, de-duplicating by place id.
 */

export type Rect = { north: number; south: number; east: number; west: number };
export type PlaceQuery = { textQuery: string; includedType?: string };
export type Place = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
  location?: { latitude: number; longitude: number };
  nationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  googleMapsUri?: string;
  primaryType?: string;
};

const URL = "https://places.googleapis.com/v1/places:searchText";
const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.location",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "places.googleMapsUri",
  "places.primaryType",
  "nextPageToken",
].join(",");
const PAGE = 20;
const PAGES = 3;
export const MAX_DEPTH = 2;

export class PlacesError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Four quadrants of a rectangle. */
export function splitRect(r: Rect): Rect[] {
  const midLat = (r.north + r.south) / 2;
  const midLng = (r.east + r.west) / 2;
  return [
    { north: r.north, south: midLat, west: r.west, east: midLng },
    { north: r.north, south: midLat, west: midLng, east: r.east },
    { north: midLat, south: r.south, west: r.west, east: midLng },
    { north: midLat, south: r.south, west: midLng, east: r.east },
  ];
}

type Fetcher = (body: Record<string, unknown>) => Promise<{ places?: Place[]; nextPageToken?: string }>;

async function googleFetch(body: Record<string, unknown>) {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) throw new PlacesError("Business search isn't set up: add GOOGLE_MAPS_SERVER_KEY.");
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { places?: Place[]; nextPageToken?: string; error?: { status?: string; message?: string } };
  if (!res.ok) {
    if (data.error?.status === "PERMISSION_DENIED")
      throw new PlacesError("Google refused the search: enable “Places API (New)” for your server key in Google Cloud.", res.status);
    throw new PlacesError(`Google search failed (${res.status}). Try again.`, res.status);
  }
  return data;
}

/**
 * All places for one query inside `rect`, tiling when Google's 60-result cap is hit.
 * `budget.left` is decremented per request; searching stops (partial results) at zero.
 */
export async function searchRect(
  q: PlaceQuery,
  rect: Rect,
  budget: { left: number; used: number },
  depth = 0,
  fetcher: Fetcher = googleFetch,
): Promise<Place[]> {
  const found: Place[] = [];
  let token: string | undefined;
  for (let page = 0; page < PAGES && budget.left > 0; page++) {
    budget.left--;
    budget.used++;
    const data = await fetcher({
      textQuery: q.textQuery,
      ...(q.includedType ? { includedType: q.includedType, strictTypeFiltering: true } : {}),
      pageSize: PAGE,
      regionCode: "US",
      locationRestriction: { rectangle: { low: { latitude: rect.south, longitude: rect.west }, high: { latitude: rect.north, longitude: rect.east } } },
      ...(token ? { pageToken: token } : {}),
    });
    found.push(...(data.places ?? []));
    token = data.nextPageToken;
    if (!token) break;
  }
  // A full 60 means Google stopped, not that the area ran out: search the quadrants too.
  if (found.length >= PAGE * PAGES && depth < MAX_DEPTH && budget.left > 0) {
    const tiles = await Promise.all(splitRect(rect).map((t) => searchRect(q, t, budget, depth + 1, fetcher)));
    return dedupe([...found, ...tiles.flat()]);
  }
  return found;
}

export function dedupe(places: Place[]): Place[] {
  const seen = new Map<string, Place>();
  for (const p of places) if (p.id && !seen.has(p.id)) seen.set(p.id, p);
  return [...seen.values()];
}

/** Center of a rectangle. */
export const rectCenter = (r: Rect): LatLng => ({ lat: (r.north + r.south) / 2, lng: (r.east + r.west) / 2 });
