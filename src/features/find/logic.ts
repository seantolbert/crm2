import { createIndex, dedupeKeys, type MatchReason } from "@/lib/utils/dedupe";
import { toCsv } from "@/lib/utils/csv";
import { formatPhone } from "@/lib/utils/normalize";

/**
 * Find (Phase 2): Places results → candidates → filtered, matched against your
 * businesses, then added or exported. Rules ported from ../crm/js/lib/prospect.js.
 */

/** Chains and franchises a local-website pitch doesn't fit. Matched as substrings of the name. */
const FRANCHISE_KEYWORDS = [
  "roto-rooter", "mr. rooter", "mister sparky", "mr. electric", "aire serv", "aire-serv", "servicemaster", "chem-dry",
  "trugreen", "mosquito squad", "lawn doctor", "one hour", "comfort systems", "carrier", "lennox", "trane", "service experts",
  "neighborly", "homeadvisor", "angi", "jiffy lube", "midas", "meineke", "valvoline", "take 5", "ups store", "fastsigns",
  "sign-a-rama", "minuteman press", "party city", "petsmart", "petco", "jan-pro", "coverall", "great clips", "supercuts",
  "sport clips", "fantastic sams", "fedex", "staples", "office depot", "usps", "sherwin-williams", "home depot", "lowe's",
  "u-haul", "uhaul", "sunbelt rentals", "hertz", "napa auto", "pep boys", "monro", "firestone", "goodyear", "precision tune",
  "safelite", "christian brothers", "tires plus", "mavis", "ntb", "caliber collision", "maaco", "ziebart", "stanley steemer",
  "molly maid", "merry maids", "maid brigade", "walmart", "costco", "target", "cvs", "walgreens", "7-eleven", "smoke shop 4 less",
];
const SOCIAL_OR_DIRECTORY = [
  "facebook.com", "fb.com", "instagram.com", "yelp.com", "nextdoor.com", "linkedin.com", "linktr.ee", "tiktok.com", "x.com",
  "twitter.com", "thumbtack.com", "angi.com", "homeadvisor.com", "bbb.org", "google.com", "business.site", "g.page", "bit.ly",
  "booksy.com", "squareup.com", "square.site", "vagaro.com", "styleseat.com", "schedulicity.com",
];

export function isFranchise(name: string): boolean {
  const n = name.toLowerCase();
  return FRANCHISE_KEYWORDS.some((k) => n.includes(k));
}

/** The listing's link with Google's /url redirect unwrapped; null when not http(s). */
export function listedUrl(url: string | null | undefined): string | null {
  let u: URL;
  try {
    u = new URL(String(url ?? "").trim());
  } catch {
    return null;
  }
  const target = /(^|\.)google\.com$/i.test(u.hostname) && u.pathname === "/url" ? (u.searchParams.get("url") ?? u.searchParams.get("q")) : null;
  if (target && target !== url) return listedUrl(target);
  return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
}

/** True unless the link is missing or only a social, booking or directory page. */
export function hasRealWebsite(url: string | null | undefined): boolean {
  const link = listedUrl(url);
  if (!link) return false;
  const host = new URL(link).hostname.toLowerCase();
  return !SOCIAL_OR_DIRECTORY.some((d) => host === d || host.endsWith(`.${d}`));
}

type PlaceLike = {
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
};

export type Candidate = {
  placeId: string;
  name: string;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  website: string | null; // real site only
  listedUrl: string | null; // whatever Google lists, e.g. a Facebook page
  lat: number;
  lng: number;
  rating: number | null;
  reviews: number;
  open: boolean;
  franchise: boolean;
  mapsUrl: string | null;
  productIds: string[];
};

/** Places result → candidate, or null without a location. Address parts come from addressComponents. */
export function toCandidate(p: PlaceLike, productId: string): Candidate | null {
  if (!p.id || !p.location) return null;
  const comp = (type: string, short = false) => {
    const c = p.addressComponents?.find((x) => x.types?.includes(type));
    return (short ? c?.shortText : c?.longText) ?? null;
  };
  const street = [comp("street_number"), comp("route", true)].filter(Boolean).join(" ") || p.formattedAddress?.split(",")[0]?.trim() || null;
  const name = p.displayName?.text?.trim() ?? "";
  const listed = listedUrl(p.websiteUri);
  return {
    placeId: p.id,
    name,
    street,
    city: comp("locality") ?? comp("postal_town") ?? comp("sublocality") ?? comp("neighborhood"),
    state: comp("administrative_area_level_1", true),
    zip: comp("postal_code"),
    phone: p.nationalPhoneNumber ? formatPhone(p.nationalPhoneNumber) : null,
    website: hasRealWebsite(listed) ? listed : null,
    listedUrl: listed,
    lat: p.location.latitude,
    lng: p.location.longitude,
    rating: typeof p.rating === "number" ? p.rating : null,
    reviews: p.userRatingCount ?? 0,
    open: (p.businessStatus ?? "OPERATIONAL") === "OPERATIONAL",
    franchise: isFranchise(name),
    mapsUrl: p.googleMapsUri ?? null,
    productIds: [productId],
  };
}

/** One candidate per place; a place found for several products keeps all of them, in order. */
export function mergeCandidates(list: Candidate[]): Candidate[] {
  const byId = new Map<string, Candidate>();
  for (const c of list) {
    const prev = byId.get(c.placeId);
    if (!prev) byId.set(c.placeId, { ...c, productIds: [...c.productIds] });
    else for (const id of c.productIds) if (!prev.productIds.includes(id)) prev.productIds.push(id);
  }
  return [...byId.values()];
}

export type FindFilters = { inTownOnly: boolean; noSiteOnly: boolean; minReviews: number; skipFranchises: boolean; openOnly: boolean; hideExisting: boolean };
export const DEFAULT_FIND_FILTERS: FindFilters = { inTownOnly: true, noSiteOnly: false, minReviews: 0, skipFranchises: true, openOnly: true, hideExisting: false };

export type Existing = { id: string; name: string; phone: string | null; website: string | null; postal_code: string | null; google_place_id: string | null };
export type Matched = Candidate & { existing: { id: string; name: string; by: MatchReason } | null };

/** Marks candidates you already have (by place id, phone, website domain, or name + ZIP). */
export function matchExisting(candidates: Candidate[], existing: Existing[]): Matched[] {
  const index = createIndex<Existing>();
  for (const e of existing) index.add(dedupeKeys(e), e);
  return candidates.map((c) => {
    const hit = index.match(dedupeKeys({ google_place_id: c.placeId, phone: c.phone, website: c.website, name: c.name, postal_code: c.zip }));
    return { ...c, existing: hit ? { id: hit.entry.id, name: hit.entry.name, by: hit.by } : null };
  });
}

const sameCity = (a: string | null, b: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Why a candidate is hidden, or null when it passes. Shown as a count per reason. */
export function filterReason(c: Matched, f: FindFilters, townCity: string | null): string | null {
  if (f.openOnly && !c.open) return "Closed";
  if (f.inTownOnly && townCity && !sameCity(c.city, townCity)) return "Outside the town";
  if (f.skipFranchises && c.franchise) return "Chain or franchise";
  if (f.noSiteOnly && c.website) return "Has a website";
  if (c.reviews < f.minReviews) return "Too few reviews";
  if (f.hideExisting && c.existing) return "Already in Fieldwork";
  return null;
}

/** import_businesses rows for the selected candidates, one batch per product (the first product each matched). */
export function importBatches(selected: Matched[]): { productId: string; rows: Record<string, unknown>[] }[] {
  const batches = new Map<string, Record<string, unknown>[]>();
  for (const c of selected) {
    const productId = c.productIds[0]!;
    const business = {
      name: c.name,
      address: c.street,
      city: c.city,
      state: c.state,
      postal_code: c.zip,
      phone: c.phone,
      website: c.website,
      google_place_id: c.placeId,
      latitude: c.lat,
      longitude: c.lng,
      target_product_id: productId,
    };
    const row = c.existing ? { action: "update", existing_id: c.existing.id, business } : { action: "create", business };
    batches.set(productId, [...(batches.get(productId) ?? []), row]);
  }
  return [...batches].map(([productId, rows]) => ({ productId, rows }));
}

/** Header row Fieldwork's CSV import maps automatically (see features/import/logic.ts autoMap). */
export const FIELDWORK_CSV_HEADERS = ["Business Name", "Industry", "Address", "City", "State", "Zip", "Phone", "Website", "Google Place ID", "Latitude", "Longitude"];

export function toFieldworkCsv(rows: Candidate[], industryFor: (c: Candidate) => string): string {
  return toCsv(
    FIELDWORK_CSV_HEADERS,
    rows.map((c) => [c.name, industryFor(c), c.street, c.city, c.state, c.zip, c.phone, c.website, c.placeId, c.lat.toFixed(6), c.lng.toFixed(6)]),
  );
}

/** "falls-church-va_auto-repair_2026-11-27.csv" */
export function csvFileName(town: string, product: string, day: string): string {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${slug(town)}_${slug(product)}_${day}.csv`;
}
