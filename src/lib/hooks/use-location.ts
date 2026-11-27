"use client";
import { useEffect, useState } from "react";
import type { LatLng } from "@/lib/maps/geo";

export type Geo = { state: "idle" | "asking" | "denied" | "unavailable" } | { state: "ok"; here: LatLng };

/** Current position, asked for only when already granted or when the rep taps "Use my location". */
export function useLocation() {
  const [geo, setGeo] = useState<Geo>({ state: "idle" });
  const request = () => {
    if (!("geolocation" in navigator)) return setGeo({ state: "unavailable" });
    setGeo({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo({ state: "ok", here: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      (e) => setGeo({ state: e.code === e.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 10_000 },
    );
  };
  useEffect(() => {
    let cancelled = false;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((s) => {
        if (!cancelled && s.state === "granted") request();
        if (!cancelled && s.state === "denied") setGeo({ state: "denied" });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return { geo, request };
}
