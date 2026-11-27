import "server-only";
import { cache } from "react";
import type { AssessmentStatus, InteractionType, Stage } from "@/config/domain";
import { getSettings } from "@/features/settings/queries";
import { computeRoute, type RouteSummary } from "@/lib/maps/routes-api";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/utils/dates";

export type RouteStop = {
  id: string;
  order: number;
  status: "pending" | "visited" | "skipped";
  visitedAt: string | null;
  business: {
    id: string;
    name: string;
    industry: string | null;
    lat: number | null;
    lng: number | null;
    placeId: string | null;
    address: string | null;
    stage: Stage;
    siteStatus: AssessmentStatus;
    siteScore: number | null;
    lastInteractionType: InteractionType | null;
    lastInteractionAt: string | null;
    nextTaskTitle: string | null;
    nextTaskDueAt: string | null;
    productId: string | null;
  };
  /** Distance/time of the leg arriving at this stop (null for the first stop or when unknown). */
  legMeters: number | null;
  legSeconds: number | null;
};

export type RouteDetail = {
  id: string;
  name: string | null;
  date: string;
  status: "planned" | "active" | "completed";
  stops: RouteStop[];
  summary: RouteSummary | null;
  visitedCount: number;
  /** Remaining travel (from the last visited stop) + visit time per remaining stop. */
  remainingSeconds: number | null;
};

export async function getRoute(routeId: string): Promise<RouteDetail | null> {
  const supabase = await createClient();
  const { data: route } = await supabase.from("routes").select("id, name, route_date, status").eq("id", routeId).maybeSingle();
  if (!route) return null;
  return hydrate(route);
}

/** Today's route in the user's zone (the open one if several). */
export const getTodayRoute = cache(async (): Promise<RouteDetail | null> => {
  const { timezone } = await getSettings();
  const supabase = await createClient();
  const { data: routes } = await supabase
    .from("routes")
    .select("id, name, route_date, status")
    .eq("route_date", dayKey(new Date(), timezone))
    .order("created_at", { ascending: false });
  const route = routes?.find((r) => r.status !== "completed") ?? routes?.[0];
  return route ? hydrate(route) : null;
});

async function hydrate(route: { id: string; name: string | null; route_date: string; status: string }): Promise<RouteDetail> {
  const supabase = await createClient();
  const settings = await getSettings();
  const { data: stopRows } = await supabase
    .from("route_stops")
    .select("id, stop_order, status, visited_at, business_id")
    .eq("route_id", route.id)
    .order("stop_order");
  const ids = (stopRows ?? []).map((s) => s.business_id);
  const { data: biz } = ids.length
    ? await supabase
        .from("business_list")
        .select("id, name, industry, latitude, longitude, google_place_id, address, stage, website_assessment_status, website_score, last_interaction_type, last_interaction_at, next_task_title, next_task_due_at, target_product_id")
        .in("id", ids)
    : { data: [] };
  const byId = new Map((biz ?? []).map((b) => [b.id!, b]));

  const stops: RouteStop[] = (stopRows ?? []).map((s) => {
    const b = byId.get(s.business_id);
    return {
      id: s.id,
      order: s.stop_order,
      status: s.status as RouteStop["status"],
      visitedAt: s.visited_at,
      legMeters: null,
      legSeconds: null,
      business: {
        id: s.business_id,
        name: b?.name ?? "Unknown business",
        industry: b?.industry ?? null,
        lat: b?.latitude ?? null,
        lng: b?.longitude ?? null,
        placeId: b?.google_place_id ?? null,
        address: b?.address ?? null,
        stage: (b?.stage as Stage) ?? "prospect",
        siteStatus: (b?.website_assessment_status as AssessmentStatus) ?? "not_audited",
        siteScore: b?.website_score ?? null,
        lastInteractionType: (b?.last_interaction_type as InteractionType) ?? null,
        lastInteractionAt: b?.last_interaction_at ?? null,
        nextTaskTitle: b?.next_task_title ?? null,
        nextTaskDueAt: b?.next_task_due_at ?? null,
        productId: b?.target_product_id ?? null,
      },
    };
  });

  // Route geometry over stops that have coordinates.
  const located = stops.filter((s) => s.business.lat != null && s.business.lng != null);
  const summary = await computeRoute(
    located.map((s) => ({ lat: s.business.lat!, lng: s.business.lng! })),
    settings.travelMode,
  );
  if (summary) {
    located.forEach((s, i) => {
      if (i === 0) return;
      const leg = summary.legs[i - 1];
      s.legMeters = leg?.distanceMeters ?? null;
      s.legSeconds = leg?.durationSeconds ?? null;
    });
  }

  const visitedCount = stops.filter((s) => s.status === "visited").length;
  const remaining = stops.filter((s) => s.status === "pending");
  let remainingSeconds: number | null = null;
  if (summary?.source === "routes_api") {
    const travel = remaining.reduce((sum, s) => sum + (s.legSeconds ?? 0), 0);
    remainingSeconds = travel + remaining.length * settings.visitMinutes * 60;
  }

  return {
    id: route.id,
    name: route.name,
    date: route.route_date,
    status: route.status as RouteDetail["status"],
    stops,
    summary,
    visitedCount,
    remainingSeconds,
  };
}

export type RouteSummaryRow = { id: string; name: string | null; date: string; status: string; stopCount: number; visitedCount: number };

/** Recent routes for the /routes index, newest first. */
export async function getRecentRoutes(limit = 14): Promise<RouteSummaryRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("routes")
    .select("id, name, route_date, status, route_stops(status)")
    .order("route_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    date: r.route_date,
    status: r.status,
    stopCount: r.route_stops.length,
    visitedCount: r.route_stops.filter((s) => s.status === "visited").length,
  }));
}
