"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, uuid, type ActionResult } from "@/lib/validation/action";
import { PRODUCT_KINDS } from "./types";

const words = (max: number) =>
  z
    .array(z.string().trim().toLowerCase().min(1).max(60))
    .max(max)
    .transform((a) => [...new Set(a)]);

const productSchema = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1, "Name the product").max(120),
    short_name: z.string().trim().max(40).optional().transform((v) => v || null),
    kind: z.enum(PRODUCT_KINDS),
    place_types: words(10).pipe(z.array(z.string().regex(/^[a-z_]+$/, "Google types look like car_repair"))),
    search_terms: words(20),
    one_time_value: z.number().min(0).max(10_000_000),
    monthly_value: z.number().min(0).max(1_000_000),
    pitch: z.string().trim().max(5000).optional().transform((v) => v || null),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
    active: z.boolean().default(true),
    sort_order: z.number().int().min(0).max(10_000).default(0),
  })
  .refine((p) => p.place_types.length || p.search_terms.length, { message: "Add at least one search word so Find can look for buyers", path: ["search_terms"] });
export type ProductInput = z.input<typeof productSchema>;

export async function saveProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const res = id
    ? await supabase.from("products").update(row).eq("id", id).select("id").single()
    : await supabase.from("products").insert(row).select("id").single();
  if (res.error) return dbError(res.error);
  revalidatePath("/", "layout");
  return ok({ id: res.data.id });
}

/** Adds several starter products at once (first-run setup). Skips names you already have. */
export async function addProducts(inputs: ProductInput[]): Promise<ActionResult<{ count: number }>> {
  const rows = [];
  for (const [i, input] of inputs.entries()) {
    const parsed = productSchema.safeParse({ ...input, sort_order: i });
    if (!parsed.success) return fromZod(parsed.error);
    const { id: _id, ...row } = parsed.data;
    void _id;
    rows.push(row);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").upsert(rows, { onConflict: "user_id,name", ignoreDuplicates: true }).select("id");
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ count: data?.length ?? 0 });
}

/** Deleting keeps businesses and deals; they just lose the product tag. */
export async function deleteProduct(productId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(productId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.from("products").delete().eq("id", id.data);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: id.data });
}
