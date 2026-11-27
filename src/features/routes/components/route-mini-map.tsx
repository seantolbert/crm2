import { decodePolyline } from "@/lib/maps/polyline";
import type { RouteStop } from "../queries";

/**
 * The dashboard route thumbnail (1b): the real stop geometry projected onto the
 * design's abstract dark map — faint street grid, dashed mint path, green visited
 * dots, a numbered ring on the next stop, grey pending dots.
 */
export function RouteMiniMap({ stops, polyline, width = 350, height = 112 }: { stops: RouteStop[]; polyline: string | null; width?: number; height?: number }) {
  const located = stops.filter((s) => s.business.lat != null && s.business.lng != null);
  const path: [number, number][] = polyline ? decodePolyline(polyline) : located.map((s) => [s.business.lat!, s.business.lng!]);
  const all = [...path, ...located.map((s) => [s.business.lat!, s.business.lng!] as [number, number])];

  const pad = 22;
  let project: (p: [number, number]) => [number, number] = () => [width / 2, height / 2];
  if (all.length) {
    const lats = all.map((p) => p[0]);
    const lngs = all.map((p) => p[1]);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    // Schematic, like the design's thumbnail: each axis is fitted to the card independently
    // so stops spread across it. Order and relative direction are preserved, not true scale.
    const spanX = Math.max(maxLng - minLng, 1e-6);
    const spanY = Math.max(maxLat - minLat, 1e-6);
    project = ([lat, lng]) => [pad + ((lng - minLng) / spanX) * (width - pad * 2), height - (pad * 0.6 + ((lat - minLat) / spanY) * (height - pad * 1.2))];
  }
  const nextId = stops.find((s) => s.status === "pending")?.id;
  const d = path.map((p, i) => `${i ? "L" : "M"}${project(p).map((v) => v.toFixed(1)).join(" ")}`).join(" ");

  return (
    <div className="relative overflow-hidden bg-ground" style={{ height }}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden>
        <path d={`M-10 ${height - 12} L${width + 10} 10`} stroke="#22323B" strokeWidth="9" />
        <path d={`M${width * 0.57} -5 L${width * 0.49} ${height + 8}`} stroke="#1C2A32" strokeWidth="6" />
        <path d={`M-10 40 H${width + 10} M-10 75 H${width + 10} M${width * 0.23} -5 V${height + 8} M${width * 0.8} -5 V${height + 8}`} stroke="#17232A" strokeWidth="2" />
        {d ? <path d={d} stroke="var(--primary)" strokeWidth="2" strokeDasharray="4 4" fill="none" /> : null}
      </svg>
      {located.map((s) => {
        const [x, y] = project([s.business.lat!, s.business.lng!]);
        const isNext = s.id === nextId;
        const size = isNext ? 18 : 12;
        return (
          <span
            key={s.id}
            className="absolute flex items-center justify-center rounded-full border-2 text-[10px] font-bold"
            style={{
              left: `${(x / width) * 100}%`,
              top: y - size / 2,
              width: size,
              height: size,
              marginLeft: -size / 2,
              background: isNext ? "var(--background)" : s.status === "visited" ? "var(--success)" : "var(--subtle)",
              borderColor: isNext ? "var(--primary)" : "var(--ground)",
              color: "var(--primary)",
            }}
          >
            {isNext ? s.order : null}
          </span>
        );
      })}
    </div>
  );
}
