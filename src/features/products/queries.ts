import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Product, ProductKind } from "./types";

/** Your products in display order (active first). Cached per request. */
export const getProducts = cache(async (): Promise<Product[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select("*").order("active", { ascending: false }).order("sort_order").order("name");
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    shortName: p.short_name,
    kind: p.kind as ProductKind,
    placeTypes: p.place_types,
    searchTerms: p.search_terms,
    oneTimeValue: Number(p.one_time_value),
    monthlyValue: Number(p.monthly_value),
    pitch: p.pitch,
    color: p.color,
    active: p.active,
    sortOrder: p.sort_order,
  }));
});
