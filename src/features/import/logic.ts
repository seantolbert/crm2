import { createIndex, dedupeKeys, type MatchReason } from "@/lib/utils/dedupe";
import { isEmail, isValidPhone, safeUrl } from "@/lib/utils/normalize";

/** The import_businesses RPC accepts at most this many rows per file. */
export const MAX_ROWS = 2000;
export const MAX_BYTES = 5 * 1024 * 1024;

export const FIELDS = [
  "name",
  "industry",
  "address",
  "city",
  "state",
  "postal_code",
  "phone",
  "website",
  "google_place_id",
  "latitude",
  "longitude",
  "contact_name",
  "contact_email",
  "contact_role",
] as const;
export type Field = (typeof FIELDS)[number];
export type Mapping = (Field | null)[]; // index = CSV column, null = don't import

export const FIELD_LABEL: Record<Field, string> = {
  name: "Business name",
  industry: "Industry",
  address: "Address",
  city: "City",
  state: "State",
  postal_code: "Postal code",
  phone: "Phone",
  website: "Website",
  google_place_id: "Google Place ID",
  latitude: "Latitude",
  longitude: "Longitude",
  contact_name: "Contact name",
  contact_email: "Contact email",
  contact_role: "Contact role",
};

/** Header words that identify a field, checked after lowercasing and stripping punctuation. */
const SYNONYMS: [Field, RegExp][] = [
  ["google_place_id", /^(google )?place ?id$/],
  ["contact_email", /^(contact |owner )?e ?mail( address)?$/],
  ["contact_role", /^(contact )?(role|position|job title|contact title)$/],
  ["contact_name", /^(contact|owner|manager|contact name|owner name|decision maker)$/],
  ["name", /^(business|company|business name|company name|name|title|store|shop|place|organization)$/],
  ["industry", /^(industry|category|categories|type|business type|niche|vertical|main category)$/],
  ["address", /^(address|street|street address|address 1|address line 1|full address|location)$/],
  ["city", /^(city|town|locality)$/],
  ["state", /^(state|province|region|st)$/],
  ["postal_code", /^(zip|zip code|zipcode|postal|postal code|postcode)$/],
  ["phone", /^(phone|phone number|telephone|tel|phone #|mobile|business phone)$/],
  ["website", /^(website|site|url|web|domain|homepage|web site)$/],
  ["latitude", /^(lat|latitude)$/],
  ["longitude", /^(lng|lon|long|longitude)$/],
];

const clean = (h: string) => h.toLowerCase().replace(/[_\-.]+/g, " ").replace(/[^a-z0-9# ]/g, "").replace(/\s+/g, " ").trim();

/** Best guess for each column; each field is used once, first column wins. */
export function autoMap(headers: string[]): Mapping {
  const used = new Set<Field>();
  return headers.map((h) => {
    const c = clean(h);
    const hit = SYNONYMS.find(([f, re]) => !used.has(f) && re.test(c));
    if (!hit) return null;
    used.add(hit[0]);
    return hit[0];
  });
}

export type ImportBusiness = {
  name: string;
  industry: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  phone: string | null;
  website: string | null;
  google_place_id: string | null;
  latitude: number | null;
  longitude: number | null;
};
export type ImportContact = { name: string; email: string | null; role: string | null };
export type Candidate = { row: number; business: ImportBusiness; contact: ImportContact | null };
export type Skipped = { row: number; reason: string; values: string[] };
export type Warnings = { invalidPhone: number[]; invalidWebsite: number[]; invalidEmail: number[]; badCoordinates: number[] };

const text = (v: string | undefined, max: number) => {
  const s = (v ?? "").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
};
const num = (v: string | undefined, min: number, max: number) => {
  const s = (v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? n : NaN;
};

/**
 * Turns mapped CSV rows into import candidates. Invalid optional values are dropped with a
 * warning rather than failing the row. Rows are skipped only when they can't become a useful
 * prospect: no name, or no address and no coordinates. Row numbers are 1-based data rows.
 */
export function buildCandidates(rows: string[][], mapping: Mapping): { candidates: Candidate[]; skipped: Skipped[]; warnings: Warnings } {
  const col = (f: Field) => mapping.indexOf(f);
  const at = (r: string[], f: Field) => (col(f) >= 0 ? r[col(f)] : undefined);
  const candidates: Candidate[] = [];
  const skipped: Skipped[] = [];
  const warnings: Warnings = { invalidPhone: [], invalidWebsite: [], invalidEmail: [], badCoordinates: [] };

  rows.forEach((r, i) => {
    const row = i + 1;
    const name = text(at(r, "name"), 200);
    if (!name) return void skipped.push({ row, reason: "Missing business name", values: r });

    let lat = num(at(r, "latitude"), -90, 90);
    let lng = num(at(r, "longitude"), -180, 180);
    if (Number.isNaN(lat) || Number.isNaN(lng) || (lat == null) !== (lng == null)) {
      if ((at(r, "latitude") ?? "").trim() || (at(r, "longitude") ?? "").trim()) warnings.badCoordinates.push(row);
      lat = null;
      lng = null;
    }
    const address = text(at(r, "address"), 300);
    if (!address && lat == null) return void skipped.push({ row, reason: "Missing address", values: r });

    const rawPhone = text(at(r, "phone"), 40);
    const phone = rawPhone && isValidPhone(rawPhone) ? rawPhone : null;
    if (rawPhone && !phone) warnings.invalidPhone.push(row);

    const rawSite = text(at(r, "website"), 500);
    const website = rawSite ? safeUrl(rawSite) : null;
    if (rawSite && !website) warnings.invalidWebsite.push(row);

    const contactName = text(at(r, "contact_name"), 200);
    const rawEmail = text(at(r, "contact_email"), 320);
    const email = rawEmail && isEmail(rawEmail) ? rawEmail.toLowerCase() : null;
    if (rawEmail && !email) warnings.invalidEmail.push(row);

    candidates.push({
      row,
      business: {
        name,
        industry: text(at(r, "industry"), 100),
        address,
        city: text(at(r, "city"), 100),
        state: text(at(r, "state"), 50),
        postal_code: text(at(r, "postal_code"), 20),
        phone,
        website,
        google_place_id: text(at(r, "google_place_id"), 300),
        latitude: lat,
        longitude: lng,
      },
      contact: contactName ? { name: contactName, email, role: text(at(r, "contact_role"), 100) } : null,
    });
  });
  return { candidates, skipped, warnings };
}

export type Existing = { id: string; name: string; phone: string | null; website: string | null; postal_code: string | null; google_place_id: string | null };
export type Planned =
  | (Candidate & { action: "create" })
  | (Candidate & { action: "update"; existing: Existing; by: MatchReason });

/**
 * Matches candidates against your businesses (→ merge, the default) and against earlier
 * rows in the same file (→ skipped as a duplicate of that row).
 */
export function planImport(candidates: Candidate[], existing: Existing[]): { planned: Planned[]; duplicates: Skipped[] } {
  const known = createIndex<Existing>();
  for (const e of existing) known.add(dedupeKeys(e), e);
  const seen = createIndex<number>();
  const planned: Planned[] = [];
  const duplicates: Skipped[] = [];
  for (const c of candidates) {
    const keys = dedupeKeys(c.business);
    const earlier = seen.match(keys);
    if (earlier) {
      duplicates.push({ row: c.row, reason: `Duplicate of row ${earlier.entry}`, values: [] });
      continue;
    }
    seen.add(keys, c.row);
    const hit = known.match(keys);
    planned.push(hit ? { ...c, action: "update", existing: hit.entry, by: hit.by } : { ...c, action: "create" });
  }
  return { planned, duplicates };
}

export const MATCH_LABEL: Record<MatchReason, string> = {
  place_id: "same Google place",
  phone: "same phone",
  domain: "same website",
  name: "same name and ZIP",
};
