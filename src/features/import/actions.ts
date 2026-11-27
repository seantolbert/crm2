"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { geocodeAll } from "@/lib/maps/geocode";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, type ActionResult } from "@/lib/validation/action";
import { MAX_ROWS } from "./logic";

const str = (max: number) => z.string().trim().max(max).nullable();
const business = z.object({
  name: z.string().trim().min(1).max(200),
  industry: str(100),
  address: str(300),
  city: str(100),
  state: str(50),
  postal_code: str(20),
  phone: str(40),
  website: z.url({ protocol: /^https?$/ }).max(500).nullable(),
  google_place_id: str(300),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});
const row = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), business, contact: z.object({ name: z.string().trim().min(1).max(200), email: z.email().nullable(), role: str(100) }).nullable() }),
  z.object({ action: z.literal("update"), existing_id: z.uuid(), business, contact: z.object({ name: z.string().trim().min(1).max(200), email: z.email().nullable(), role: str(100) }).nullable() }),
]);
const importSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  rowCount: z.number().int().min(0).max(100_000),
  skipped: z.array(z.object({ row: z.number().int(), reason: z.string().max(200) })).max(100_000),
  rows: z.array(row).min(1).max(MAX_ROWS),
});
export type ImportInput = z.input<typeof importSchema>;
export type ImportResult = { importId: string; created: number; merged: number; skipped: number; located: number; unlocated: number };

/**
 * Commits a reviewed import in one transaction (import_businesses RPC). Rows without
 * coordinates are geocoded first when a server key is configured; the rest import
 * without a location and are counted as unlocated.
 */
export async function importBusinesses(input: ImportInput): Promise<ActionResult<ImportResult>> {
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { fileName, rowCount, skipped, rows } = parsed.data;

  const needs = rows.map((r) => (r.business.latitude == null ? [r.business.address, r.business.city, r.business.state, r.business.postal_code].filter(Boolean).join(", ") || null : null));
  const found = await geocodeAll(needs);
  rows.forEach((r, i) => {
    const g = found[i];
    if (g) {
      r.business.latitude = g.lat;
      r.business.longitude = g.lng;
      r.business.google_place_id ??= g.placeId;
    }
  });
  const unlocated = rows.filter((r) => r.business.latitude == null).length;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_businesses", {
    p_import: {
      file_name: fileName,
      row_count: rowCount,
      skipped_count: skipped.length,
      ungeocoded_count: unlocated,
      errors: skipped.slice(0, 500),
      rows,
    },
  });
  if (error) return dbError(error, "The import didn't go through, so nothing was added. Try again.");
  const r = (data ?? {}) as Record<string, unknown>;
  revalidatePath("/", "layout");
  return ok({
    importId: String(r.import_id),
    created: Number(r.created ?? 0),
    merged: Number(r.merged ?? 0),
    skipped: skipped.length,
    located: rows.length - unlocated,
    unlocated,
  });
}
