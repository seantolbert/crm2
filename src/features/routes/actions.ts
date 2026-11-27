"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSettings } from "@/features/settings/queries";
import type { LatLng } from "@/lib/maps/geo";
import { orderStops } from "@/lib/maps/optimize";
import { optimizeOrder } from "@/lib/maps/routes-api";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, fromZod, ok, uuid, type ActionResult } from "@/lib/validation/action";

/** Map sheet "Add to Route": appends to today's open route, creating it if needed. Idempotent per business. */
export async function addRouteStop(
  businessId: string,
  routeDate?: string,
): Promise<ActionResult<{ routeId: string; stopId: string; stopOrder: number; alreadyOnRoute: boolean }>> {
  const id = uuid.safeParse(businessId);
  if (!id.success) return fromZod(id.error);
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().safeParse(routeDate);
  if (!date.success) return fromZod(date.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_route_stop", { p_business_id: id.data, p_route_date: date.data });
  if (error) return dbError(error);
  const r = (data ?? {}) as Record<string, unknown>;
  revalidatePath("/", "layout");
  return ok({ routeId: String(r.route_id), stopId: String(r.stop_id), stopOrder: Number(r.stop_order), alreadyOnRoute: Boolean(r.already_on_route) });
}

export async function removeRouteStop(stopId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(stopId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_route_stop", { p_stop_id: id.data });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: id.data });
}

const reorderSchema = z.object({ routeId: z.uuid(), stopIds: z.array(z.uuid()).min(1).max(200) });

/** Saves a new stop order. The list must be exactly the route's stops. */
export async function reorderRouteStops(routeId: string, stopIds: string[]): Promise<ActionResult<{ id: string }>> {
  const parsed = reorderSchema.safeParse({ routeId, stopIds });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_route_stops", { p_route_id: parsed.data.routeId, p_stop_ids: parsed.data.stopIds });
  if (error) return dbError(error, "Couldn't save the new order. Refresh and try again.");
  revalidatePath("/", "layout");
  return ok({ id: parsed.data.routeId });
}

const statusSchema = z.object({ stopId: z.uuid(), status: z.enum(["pending", "skipped"]) });

/** Skip a stop (or un-skip it). Visited is only set by logging a visit. */
export async function setStopStatus(stopId: string, status: "pending" | "skipped"): Promise<ActionResult<{ id: string }>> {
  const parsed = statusSchema.safeParse({ stopId, status });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("route_stops")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.stopId)
    .neq("status", "visited")
    .select("id")
    .maybeSingle();
  if (error) return dbError(error);
  if (!data) return fail("That stop is already visited.");
  revalidatePath("/", "layout");
  return ok({ id: parsed.data.stopId });
}

const optimizeSchema = z.object({
  routeId: z.uuid(),
  origin: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable(),
});

/**
 * Reorders the pending stops into a short visiting order. Visited stops stay on top in the
 * order they happened, then the optimized pending stops, then pending stops without
 * coordinates, then skipped ones. Starts from the rep's location when given, else from the
 * last visited stop, else from the current first pending stop.
 */
export async function optimizeRoute(
  routeId: string,
  origin: LatLng | null,
): Promise<ActionResult<{ source: "routes_api" | "straight_line" | "unchanged"; previous: string[] }>> {
  const parsed = optimizeSchema.safeParse({ routeId, origin });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data: stops, error } = await supabase
    .from("route_stops")
    .select("id, status, stop_order, visited_at, businesses(latitude, longitude)")
    .eq("route_id", parsed.data.routeId)
    .order("stop_order");
  if (error) return dbError(error);
  if (!stops?.length) return fail("This route has no stops.");

  const previous = stops.map((s) => s.id);
  const coord = (s: (typeof stops)[number]): LatLng | null =>
    s.businesses?.latitude != null && s.businesses.longitude != null ? { lat: s.businesses.latitude, lng: s.businesses.longitude } : null;
  const visited = stops.filter((s) => s.status === "visited").sort((a, b) => (a.visited_at ?? "").localeCompare(b.visited_at ?? ""));
  const pending = stops.filter((s) => s.status === "pending");
  const located = pending.filter((s) => coord(s));
  const unlocated = pending.filter((s) => !coord(s));
  const skipped = stops.filter((s) => s.status === "skipped");
  if (located.length < 2) return ok({ source: "unchanged" as const, previous });

  const lastVisited = visited.length ? coord(visited[visited.length - 1]!) : null;
  const start = parsed.data.origin ?? lastVisited;
  const points = located.map((s) => coord(s)!);

  let order: number[] | null = null;
  let source: "routes_api" | "straight_line" = "straight_line";
  const { travelMode } = await getSettings();
  if (start) {
    order = await optimizeOrder(start, points, travelMode).catch(() => null);
  } else if (points.length >= 4) {
    // No outside origin: keep the first pending stop as the start, optimize the rest.
    const rest = await optimizeOrder(points[0]!, points.slice(1), travelMode).catch(() => null);
    order = rest ? [0, ...rest.map((i) => i + 1)] : null;
  }
  if (order) source = "routes_api";
  else order = orderStops(points, start);

  const next = [...visited, ...order.map((i) => located[i]!), ...unlocated, ...skipped].map((s) => s.id);
  if (next.every((id, i) => id === previous[i])) return ok({ source: "unchanged" as const, previous });
  const { error: rerr } = await supabase.rpc("reorder_route_stops", { p_route_id: parsed.data.routeId, p_stop_ids: next });
  if (rerr) return dbError(rerr);
  revalidatePath("/", "layout");
  return ok({ source, previous });
}
