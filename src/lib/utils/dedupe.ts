/**
 * Duplicate matching for CSV import. Priority: Google Place ID, then phone
 * (last 10 digits), then website domain, then normalized name + postal code.
 * Extended from ../crm js/lib/dedupe.js.
 */
import { domainOf, normalizeName, phoneDigits } from "./normalize";

export type DedupeKeys = { place: string | null; phone: string | null; domain: string | null; name: string | null };
export type MatchReason = "place_id" | "phone" | "domain" | "name";

export function dedupeKeys(b: {
  google_place_id?: string | null;
  phone?: string | null;
  website?: string | null;
  name?: string | null;
  postal_code?: string | null;
}): DedupeKeys {
  const name = normalizeName(b.name);
  const postal = String(b.postal_code ?? "").trim().slice(0, 5);
  return {
    place: b.google_place_id?.trim() || null,
    phone: phoneDigits(b.phone),
    domain: domainOf(b.website),
    name: name && postal ? `${name}|${postal}` : null,
  };
}

const ORDER: [keyof DedupeKeys, MatchReason][] = [
  ["place", "place_id"],
  ["phone", "phone"],
  ["domain", "domain"],
  ["name", "name"],
];

export function createIndex<T>() {
  const maps: Record<keyof DedupeKeys, Map<string, T>> = {
    place: new Map(),
    phone: new Map(),
    domain: new Map(),
    name: new Map(),
  };
  return {
    /** Remember an entry under each of its keys. Earlier entries win. */
    add(keys: DedupeKeys, entry: T) {
      for (const [k] of ORDER) {
        const v = keys[k];
        if (v && !maps[k].has(v)) maps[k].set(v, entry);
      }
    },
    /** First match in priority order, or null. */
    match(keys: DedupeKeys): { entry: T; by: MatchReason } | null {
      for (const [k, by] of ORDER) {
        const v = keys[k];
        const hit = v ? maps[k].get(v) : undefined;
        if (hit !== undefined) return { entry: hit, by };
      }
      return null;
    },
  };
}
