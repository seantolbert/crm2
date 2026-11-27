"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDirectory } from "@/features/businesses/queries";
import { getSettings } from "@/features/settings/queries";
import { computeRoute, optimizeOrder } from "@/lib/maps/routes-api";
import { createClient } from "@/lib/supabase/server";
import { zonedTime } from "@/lib/utils/dates";
import { dbError, fail, fromZod, ok, type ActionResult } from "@/lib/validation/action";
import { eligible, pickStops, scoreRow } from "./plan";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

const buildSchema = z.object({
  date: day,
  hours: z.number().min(0.5).max(12),
  productIds: z.array(z.uuid()).max(10),
  city: z.string().trim().max(100).nullable(),
});

export type PlannedStop = {
  id: string;
  name: string;
  meta: string;
  lat: number;
  lng: number;
  productId: string | null;
  why: "Follow-up due" | "New" | "High priority" | null;
};
export type Plan = {
  stops: PlannedStop[];
  poolSize: number;
  estMinutes: number;
  distanceMeters: number | null;
  driveSeconds: number | null;
  optimized: boolean;
  start: { lat: number; lng: number } | null;
};

/** Proposes a route for `date`: the best stops that fit your hours, in visiting order. Nothing is saved. */
export async function buildPlan(input: z.input<typeof buildSchema>): Promise<ActionResult<Plan>> {
  const parsed = buildSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { date, hours, productIds, city } = parsed.data;
  const [settings, { rows }] = await Promise.all([getSettings(), getDirectory()]);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const dayEndIso = zonedTime(y, m, d + 1, 0, 0, settings.timezone).toISOString();

  const pool = rows.filter((r) => eligible(r, { productIds, city, dayEndIso }));
  if (!pool.length) return fail(productIds.length || city ? "No unvisited businesses match those filters. Widen them, or find new ones first." : "No unvisited businesses with a location yet. Find or import some first.");

  const byId = new Map(pool.map((r) => [r.id, r]));
  const picked = pickStops({
    start: settings.start,
    candidates: pool.map((r) => ({ id: r.id, lat: r.lat!, lng: r.lng!, ...scoreRow(r, dayEndIso) })),
    minutes: hours * 60,
    visitMinutes: settings.visitMinutes,
    mode: settings.travelMode,
  });
  if (!picked.ids.length) return fail("Not even one stop fits in that time. Add hours or set a closer start.");

  // Real travel order and times when the Routes API is set up.
  let ids = picked.ids;
  let optimized = false;
  const points = () => ids.map((id) => ({ lat: byId.get(id)!.lat!, lng: byId.get(id)!.lng! }));
  if (settings.start && ids.length >= 3) {
    const order = await optimizeOrder(settings.start, points(), settings.travelMode).catch(() => null);
    if (order) {
      ids = order.map((i) => ids[i]!);
      optimized = true;
    }
  }
  const summary = await computeRoute([...(settings.start ? [settings.start] : []), ...points()], settings.travelMode).catch(() => null);
  const travelMin = summary?.durationSeconds != null ? summary.durationSeconds / 60 : picked.travelMinutes;

  const stops: PlannedStop[] = ids.map((id) => {
    const r = byId.get(id)!;
    const s = scoreRow(r, dayEndIso);
    const isNew = Date.now() - Date.parse(r.createdAt) < 3 * 86_400_000;
    return {
      id,
      name: r.name,
      meta: [r.industry, r.address?.split(",")[0]].filter(Boolean).join(" · "),
      lat: r.lat!,
      lng: r.lng!,
      productId: r.productId,
      why: s.must ? "Follow-up due" : isNew ? "New" : r.priority === "high" ? "High priority" : null,
    };
  });
  return ok({
    stops,
    poolSize: pool.length,
    estMinutes: Math.round(travelMin + stops.length * settings.visitMinutes),
    distanceMeters: summary?.distanceMeters ?? null,
    driveSeconds: summary?.source === "routes_api" ? summary.durationSeconds : null,
    optimized,
    start: settings.start,
  });
}

const createSchema = z.object({ date: day, businessIds: z.array(z.uuid()).min(1).max(60), name: z.string().trim().max(120).optional() });

/** Saves the plan as that day's route (replacing its unvisited stops if one exists). */
export async function savePlannedRoute(input: z.input<typeof createSchema>): Promise<ActionResult<{ routeId: string }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_route", {
    p_route_date: parsed.data.date,
    p_business_ids: parsed.data.businessIds,
    p_name: parsed.data.name || undefined,
  });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ routeId: data as string });
}
