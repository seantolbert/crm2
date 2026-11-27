"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { geocodeArea, type Area } from "@/lib/maps/geocode";
import { dedupe, PlacesError, searchRect, type PlaceQuery } from "@/lib/maps/places";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, fromZod, ok, type ActionResult } from "@/lib/validation/action";
import { mergeCandidates, toCandidate, type Candidate } from "./logic";

/** Requests per product per search: 3 pages for the town plus room to tile busy categories. */
const BUDGET_PER_PRODUCT = 30;

export async function lookupTown(text: string): Promise<ActionResult<Area>> {
  const t = z.string().trim().min(2, "Type a town, e.g. Falls Church, VA").max(200).safeParse(text);
  if (!t.success) return fromZod(t.error);
  if (!process.env.GOOGLE_MAPS_SERVER_KEY) return fail("Town lookup needs GOOGLE_MAPS_SERVER_KEY.");
  const area = await geocodeArea(t.data);
  return area ? ok(area) : fail(`Couldn't find “${t.data}”. Try “Town, ST”.`);
}

/** The Places queries for a product: its Google types when it has them, else its search words. */
function queriesFor(p: { place_types: string[]; search_terms: string[] }): PlaceQuery[] {
  if (p.place_types.length) return p.place_types.map((t) => ({ includedType: t, textQuery: p.search_terms[0] ?? t.replaceAll("_", " ") }));
  return p.search_terms.slice(0, 4).map((t) => ({ textQuery: t }));
}

const searchSchema = z.object({
  area: z.object({
    label: z.string().min(1).max(200),
    bounds: z.object({ north: z.number(), south: z.number(), east: z.number(), west: z.number() }),
  }),
  productIds: z.array(z.uuid()).min(1, "Pick at least one product").max(6),
});

export type SearchResult = { candidates: Candidate[]; requests: number; searchIds: Record<string, string>; partial: boolean };

/**
 * Searches the town for each product's buyers. Results aren't stored; only a history row
 * per product (town, counts) is, so you can see what you've covered.
 */
export async function searchBusinesses(input: z.input<typeof searchSchema>): Promise<ActionResult<SearchResult>> {
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { area, productIds } = parsed.data;
  const supabase = await createClient();
  const { data: products, error } = await supabase.from("products").select("id, name, place_types, search_terms").in("id", productIds);
  if (error) return dbError(error);
  if (!products?.length) return fail("Those products weren't found.");

  let requests = 0;
  let partial = false;
  const all: Candidate[] = [];
  const found: Record<string, number> = {};
  try {
    for (const p of products) {
      const budget = { left: BUDGET_PER_PRODUCT, used: 0 };
      const places = [];
      for (const q of queriesFor(p)) places.push(...(await searchRect(q, area.bounds, budget)));
      if (budget.left <= 0) partial = true;
      requests += budget.used;
      const cands = dedupe(places)
        .map((pl) => toCandidate(pl, p.id))
        .filter((c): c is Candidate => !!c && !!c.name);
      found[p.id] = cands.length;
      all.push(...cands);
    }
  } catch (e) {
    return fail(e instanceof PlacesError ? e.message : "The search failed. Try again.");
  }

  const { data: rows } = await supabase
    .from("prospect_searches")
    .insert(products.map((p) => ({ town: area.label, product_id: p.id, found: found[p.id] ?? 0, requests: Math.round(requests / products.length) })))
    .select("id, product_id");
  const searchIds = Object.fromEntries((rows ?? []).map((r) => [r.product_id!, r.id]));
  return ok({ candidates: mergeCandidates(all), requests, searchIds, partial });
}

const str = (max: number) => z.string().trim().max(max).nullable();
const addSchema = z.object({
  batches: z
    .array(
      z.object({
        productId: z.uuid(),
        productSlug: z.string().regex(/^[a-z0-9-]{1,60}$/),
        searchId: z.uuid().nullable(),
        rows: z
          .array(
            z.object({
              action: z.enum(["create", "update"]),
              existing_id: z.uuid().optional(),
              business: z.object({
                name: z.string().trim().min(1).max(200),
                address: str(300),
                city: str(100),
                state: str(50),
                postal_code: str(20),
                phone: str(40),
                website: z.url({ protocol: /^https?$/ }).max(500).nullable(),
                google_place_id: str(300),
                latitude: z.number().min(-90).max(90),
                longitude: z.number().min(-180).max(180),
                target_product_id: z.uuid(),
              }),
            }),
          )
          .min(1)
          .max(500),
      }),
    )
    .min(1)
    .max(6),
});

/** Adds the chosen businesses (new ones created, known ones gap-filled), tagged with their product. */
export async function addFoundBusinesses(input: z.input<typeof addSchema>): Promise<ActionResult<{ created: number; merged: number }>> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  let created = 0;
  let merged = 0;
  for (const b of parsed.data.batches) {
    const { data, error } = await supabase.rpc("import_businesses", {
      p_import: { file_name: `Find: ${b.productSlug}`, source: `places:${b.productSlug}`, row_count: b.rows.length, rows: b.rows },
    });
    if (error) return dbError(error, created || merged ? `Added ${created + merged}, then one batch failed. Search again to finish.` : undefined);
    const r = (data ?? {}) as { created?: number; merged?: number };
    created += Number(r.created ?? 0);
    merged += Number(r.merged ?? 0);
    if (b.searchId) await supabase.from("prospect_searches").update({ added: b.rows.length }).eq("id", b.searchId);
  }
  revalidatePath("/", "layout");
  return ok({ created, merged });
}
