import { cn } from "@/lib/utils/cn";
import { niceMax } from "../logic";

/** Collapsed table under a chart, so no value depends on hovering. */
function TableView({ rows, head }: { rows: [string, string][]; head: [string, string] }) {
  return (
    <details className="group text-[12.5px]">
      <summary className="cursor-pointer list-none text-subtle hover:text-muted-foreground">
        <span className="group-open:hidden">Show as table</span>
        <span className="hidden group-open:inline">Hide table</span>
      </summary>
      <table className="mt-2 w-full">
        <thead>
          <tr className="text-left text-subtle">
            <th className="py-1 font-medium">{head[0]}</th>
            <th className="py-1 text-right font-medium">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a} className="border-t border-divider">
              <td className="py-1.5">{a}</td>
              <td className="py-1.5 text-right font-mono tnum">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/**
 * Single-series column chart. Columns ≤24px with a 4px rounded top, square at the baseline,
 * a hairline baseline and one clean max tick. The latest column carries its value; every
 * column shows its value on hover or keyboard focus, and the table view lists them all.
 */
export function ColumnChart({
  points,
  format,
  tickLabel,
  valueHead,
  periodHead,
  empty,
}: {
  points: { label: string; value: number; tick: string; full: string }[];
  format: (n: number) => string;
  tickLabel?: (i: number, n: number) => boolean;
  valueHead: string;
  periodHead: string;
  empty?: string;
}) {
  if (empty && points.every((p) => !p.value)) return <p className="py-6 text-center text-[13px] text-subtle">{empty}</p>;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  // Ticks counted back from the latest period, so it's always labeled and spacing stays even.
  const showTick = tickLabel ?? ((i, n) => n <= 8 || (n - 1 - i) % Math.ceil(n / 6) === 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-end border-t border-divider">
          <span className="-mt-[7px] bg-card pl-1.5 font-mono text-[10.5px] text-subtle tnum">{format(max)}</span>
        </div>
        <div className="flex h-36 items-end gap-0.5 border-b border-border pt-3">
          {points.map((p, i) => {
            const last = i === points.length - 1;
            const h = max ? (p.value / max) * 100 : 0;
            return (
              <div
                key={p.label}
                tabIndex={0}
                aria-label={`${p.full}: ${format(p.value)}`}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none"
              >
                {last && p.value ? (
                  <span className="absolute -translate-y-full pb-1 font-mono text-[11px] font-medium text-foreground tnum" style={{ bottom: `${h}%` }}>
                    {format(p.value)}
                  </span>
                ) : null}
                <span
                  className={cn("w-full max-w-6 rounded-t-[4px] transition-opacity group-hover:opacity-80 group-focus-visible:outline-2 group-focus-visible:outline-primary", !p.value && "bg-transparent")}
                  style={{ height: p.value ? `max(${h}%, 2px)` : 0, background: p.value ? "var(--primary)" : undefined }}
                />
                <span
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md border border-border bg-elevated px-2 py-1 text-[12px] whitespace-nowrap shadow-float group-hover:block group-focus-visible:block"
                >
                  <strong className="font-semibold tnum">{format(p.value)}</strong> <span className="text-muted-foreground">{p.full}</span>
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-0.5" aria-hidden>
          {points.map((p, i) => (
            <span key={p.label} className="min-w-0 flex-1 text-center text-[10.5px] whitespace-nowrap text-subtle">
              {showTick(i, points.length) ? p.tick : ""}
            </span>
          ))}
        </div>
      </div>
      <TableView head={[periodHead, valueHead]} rows={points.map((p) => [p.full, format(p.value)])} />
    </div>
  );
}

/** Ranked horizontal bars: label left, bar, value at the tip; optional note per row (e.g. conversion). */
export function BarList({
  rows,
  format,
  labelHead,
  valueHead,
}: {
  rows: { label: string; value: number; note?: string | null; dot?: string }[];
  format: (n: number) => string;
  labelHead: string;
  valueHead: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-1.5">
              {r.dot ? <span aria-hidden className="size-1.5 flex-none rounded-full" style={{ background: r.dot }} /> : null}
              <span className="truncate">{r.label}</span>
            </span>
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 rounded-r-[4px] bg-primary" style={{ width: r.value ? `max(${(r.value / max) * 82}%, 3px)` : 0 }} />
              <span className="flex-none font-mono text-[12px] font-medium tnum">{format(r.value)}</span>
              {r.note ? <span className="flex-none text-[11.5px] text-subtle tnum">{r.note}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      <TableView head={[labelHead, valueHead]} rows={rows.map((r) => [r.label, format(r.value) + (r.note ? ` (${r.note})` : "")])} />
    </div>
  );
}
