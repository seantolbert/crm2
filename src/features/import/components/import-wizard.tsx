"use client";
import { ArrowRight, Check, ChevronLeft, CircleAlert, Download, FileUp, Map as MapIcon, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils/cn";
import { parseCsv, toCsv } from "@/lib/utils/csv";
import { pluralize } from "@/lib/utils/format";
import { importBusinesses, type ImportResult } from "../actions";
import {
  autoMap,
  buildCandidates,
  FIELD_LABEL,
  FIELDS,
  MATCH_LABEL,
  MAX_BYTES,
  MAX_ROWS,
  planImport,
  type Existing,
  type Field,
  type Mapping,
  type Skipped,
} from "../logic";

const STEPS = ["Upload", "Preview", "Map", "Dupes", "Confirm", "Done"] as const;
type Step = (typeof STEPS)[number];

function Stepper({ step }: { step: Step }) {
  const at = STEPS.indexOf(step);
  return (
    <div className="flex flex-col gap-2.5" aria-label={`Step ${at + 1} of ${STEPS.length}: ${step}`}>
      <div className="flex items-center" aria-hidden>
        {STEPS.map((s, i) => (
          <span key={s} className={cn("flex items-center", i < STEPS.length - 1 && "flex-1")}>
            <span
              className={cn(
                "flex size-[22px] flex-none items-center justify-center rounded-full font-mono text-[11px]",
                i < at && "bg-primary text-primary-foreground",
                i === at && "border-2 border-primary font-semibold text-primary",
                i > at && "border border-border font-medium text-subtle",
              )}
            >
              {i < at ? <Check className="size-3" strokeWidth={3} /> : i + 1}
            </span>
            {i < STEPS.length - 1 ? <span className={cn("h-0.5 flex-1", i < at ? "bg-primary" : "bg-border")} /> : null}
          </span>
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-subtle" aria-hidden>
        {STEPS.map((s, i) => (
          <span key={s} className={cn(i === at && "font-medium text-foreground")}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

function Notice({ tone = "warning", title, children }: { tone?: "warning" | "error"; title: string; children?: React.ReactNode }) {
  const color = tone === "error" ? "var(--destructive)" : "var(--warning)";
  return (
    <div className="flex gap-2.5 rounded-lg border p-3" style={{ borderColor: `color-mix(in srgb, ${color} 30%, transparent)`, background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
      <CircleAlert className="mt-px size-4 flex-none" strokeWidth={1.75} style={{ color }} aria-hidden />
      <div className="flex min-w-0 flex-col gap-[3px] text-[13px] leading-[1.4]">
        <span className="font-semibold">{title}</span>
        {children ? <span className="text-muted-foreground">{children}</span> : null}
      </div>
    </div>
  );
}

/** "Row 3" / "Rows 2, 5" / "Rows 1, 2, … and 40 more". */
const rowList = (rows: number[]) =>
  (rows.length === 1 ? "Row " : "Rows ") + (rows.length > 12 ? `${rows.slice(0, 12).join(", ")} and ${rows.length - 12} more` : rows.join(", "));

/**
 * CSV import (1g/1h): Upload → Preview → Map → Dupes → Confirm → Done. Everything up to
 * Confirm happens on the device; Confirm sends one request that geocodes (when a server key
 * is set) and commits every row in a single transaction, so a failed import adds nothing.
 */
export function ImportWizard({ existing, defaultCity }: { existing: Existing[]; defaultCity: string | null }) {
  const [step, setStep] = useState<Step>("Upload");
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<Mapping>([]);
  const [skipMatches, setSkipMatches] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<ImportResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const built = useMemo(() => (file ? buildCandidates(file.rows, mapping) : null), [file, mapping]);
  const plan = useMemo(() => (built ? planImport(built.candidates, existing) : null), [built, existing]);
  const matches = useMemo(() => plan?.planned.filter((p) => p.action === "update") ?? [], [plan]);
  const toImport = useMemo(() => plan?.planned.filter((p) => !skipMatches.has(p.row)) ?? [], [plan, skipMatches]);
  const allSkipped: Skipped[] = useMemo(
    () =>
      [
        ...(built?.skipped ?? []),
        ...(plan?.duplicates ?? []),
        ...matches.filter((m) => skipMatches.has(m.row)).map((m) => ({ row: m.row, reason: `Already have ${m.existing.name}`, values: [] })),
      ].sort((a, b) => a.row - b.row),
    [built, plan, matches, skipMatches],
  );

  async function onFile(f: File | undefined) {
    setUploadError(null);
    if (!f) return;
    if (!/\.(csv|tsv|txt)$/i.test(f.name) && !/csv|text\/plain/.test(f.type)) return setUploadError("Choose a .csv file. In Excel or Google Sheets, use File → Download → CSV.");
    if (f.size > MAX_BYTES) return setUploadError("That file is over 5 MB. Split it into smaller files.");
    const parsed = parseCsv(await f.text());
    if (!parsed.rows.length) return setUploadError("That file has a header row but no businesses under it.");
    if (parsed.rows.length > MAX_ROWS) return setUploadError(`That file has ${parsed.rows.length.toLocaleString()} rows. Import up to ${MAX_ROWS.toLocaleString()} at a time.`);
    setFile({ name: f.name, ...parsed });
    setMapping(autoMap(parsed.headers));
    setSkipMatches(new Set());
    setStep("Preview");
  }

  const setColumn = (i: number, f: Field | null) =>
    setMapping((m) => m.map((v, j) => (j === i ? f : f && v === f ? null : v)));

  function submit() {
    if (!file || !plan) return;
    setSubmitError(null);
    start(async () => {
      const res = await importBusinesses({
        fileName: file.name,
        rowCount: file.rows.length,
        skipped: allSkipped.map(({ row, reason }) => ({ row, reason })),
        rows: toImport.map((p) =>
          p.action === "update"
            ? { action: "update" as const, existing_id: p.existing.id, business: p.business, contact: p.contact }
            : { action: "create" as const, business: p.business, contact: p.contact },
        ),
      });
      if (!res.ok) return setSubmitError(res.error);
      setResult(res.data);
      setStep("Done");
    });
  }

  function downloadSkipped() {
    if (!file) return;
    const csv = toCsv(["Row", "Reason", ...file.headers], allSkipped.map((s) => [s.row, s.reason, ...(file.rows[s.row - 1] ?? [])]));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: file.name.replace(/\.\w+$/, "") + "-skipped.csv" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const mapped = mapping.filter(Boolean).length;
  const w = built?.warnings;
  const city = (() => {
    const counts = new Map<string, number>();
    for (const p of toImport) if (p.business.city) counts.set(p.business.city, (counts.get(p.business.city) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? defaultCity;
  })();

  // Footer actions per step.
  const back: Partial<Record<Step, Step>> = { Preview: "Upload", Map: "Preview", Dupes: "Map", Confirm: "Dupes" };
  const footer: Partial<Record<Step, { label: string; onClick: () => void; disabled?: boolean }>> = {
    Preview: { label: "Map columns", onClick: () => setStep("Map") },
    Map: { label: "Check duplicates", onClick: () => setStep("Dupes"), disabled: !mapping.includes("name") || !built?.candidates.length },
    Dupes: { label: "Review import", onClick: () => setStep("Confirm") },
    Confirm: { label: toImport.length ? `Import ${pluralize(toImport.length, "business", "businesses")}` : "Nothing to import", onClick: submit, disabled: !toImport.length },
  };
  const action = footer[step];

  return (
    <div className="flex min-h-[calc(100dvh-var(--safe-top))] flex-col">
      <header className="-mx-2 flex h-11 items-center justify-between">
        {back[step] && !pending ? (
          <button type="button" onClick={() => setStep(back[step]!)} aria-label="Back" className="flex size-11 items-center justify-center text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-[22px]" strokeWidth={1.75} />
          </button>
        ) : (
          <Link href="/prospects" aria-label="Close import" className="flex size-11 items-center justify-center text-muted-foreground hover:text-foreground">
            <X className="size-5" strokeWidth={1.75} />
          </Link>
        )}
        <h1 className="text-[15px] font-semibold">{step === "Done" ? "Import complete" : "Import businesses"}</h1>
        <span className="size-11" />
      </header>

      <div className="flex flex-1 flex-col gap-3.5 pt-1 pb-6">
        {step !== "Done" ? <Stepper step={step} /> : null}

        {step === "Upload" ? (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Upload a CSV</h2>
              <p className="text-[13.5px] text-muted-foreground">One business per row, with a header row. Up to {MAX_ROWS.toLocaleString()} rows; you&apos;ll match columns next.</p>
            </div>
            <label
              className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card px-5 py-10 text-center hover:bg-elevated has-[:focus-visible]:border-primary"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void onFile(e.dataTransfer.files[0]);
              }}
            >
              <span className="flex size-11 items-center justify-center rounded-md border border-border bg-background text-primary">
                <FileUp className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="text-body font-semibold">Choose a file</span>
              <span className="text-[13px] text-muted-foreground">or drop it here · .csv</span>
              <input type="file" accept=".csv,.tsv,text/csv,text/plain" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>
            {uploadError ? <Notice tone="error" title="Couldn't use that file">{uploadError}</Notice> : null}
            <p className="text-label text-subtle">Columns we recognize: business name, industry or category, address, city, state, ZIP, phone, website, owner or contact, email, latitude/longitude, Google Place ID.</p>
          </>
        ) : null}

        {step === "Preview" && file ? (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Preview</h2>
              <p className="text-[13.5px] text-muted-foreground">
                {file.name} · {pluralize(file.rows.length, "row")} · {pluralize(file.headers.length, "column")}
              </p>
            </div>
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-max min-w-full text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-border">
                    {file.headers.map((h, i) => (
                      <th key={i} className="max-w-[180px] truncate px-3 py-2 font-mono font-medium text-muted-foreground">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {file.rows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-b border-divider last:border-b-0">
                      {r.map((v, j) => (
                        <td key={j} className="max-w-[180px] truncate px-3 py-2">
                          {v || <span className="text-subtle">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {file.rows.length > 5 ? <p className="text-label text-subtle">Showing the first 5 of {file.rows.length.toLocaleString()} rows.</p> : null}
          </>
        ) : null}

        {step === "Map" && file && built && w ? (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Map columns</h2>
              <p className="text-[13.5px] text-muted-foreground">
                {file.name} · {pluralize(file.rows.length, "row")} · {pluralize(file.headers.length, "column")}. {mapped ? `We matched ${mapped} automatically.` : "Choose where each column goes."}
              </p>
            </div>
            <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
              {file.headers.map((h, i) => {
                const f = mapping[i] ?? null;
                const warn =
                  (f === "phone" && w.invalidPhone.length) ||
                  (f === "website" && w.invalidWebsite.length) ||
                  (f === "contact_email" && w.invalidEmail.length) ||
                  ((f === "latitude" || f === "longitude") && w.badCoordinates.length);
                return (
                  <div key={i} className="flex h-12 items-center gap-2.5 border-b border-elevated px-3 last:border-b-0">
                    <span className="w-24 flex-none truncate font-mono text-[12.5px] font-medium text-muted-foreground" title={h}>
                      {h}
                    </span>
                    <ArrowRight className="size-3.5 flex-none text-subtle" strokeWidth={1.75} aria-hidden />
                    <NativeSelect
                      tone="ground"
                      aria-label={`Field for column ${h}`}
                      value={f ?? ""}
                      onChange={(e) => setColumn(i, (e.target.value || null) as Field | null)}
                      className={cn("flex-1 [&_select]:h-8 [&_select]:rounded-sm [&_select]:text-[13.5px]", !f && "[&_select]:text-subtle", warn && "[&_select]:border-warning")}
                    >
                      <option value="">Don&apos;t import</option>
                      {FIELDS.map((x) => (
                        <option key={x} value={x}>
                          {FIELD_LABEL[x]}
                        </option>
                      ))}
                    </NativeSelect>
                    <span
                      className="w-4 flex-none text-center text-[14px] font-bold"
                      style={{ color: !f ? "var(--subtle)" : warn ? "var(--warning)" : "var(--success)" }}
                      aria-label={!f ? "Not imported" : warn ? "Has invalid values" : "Mapped"}
                    >
                      {!f ? "–" : warn ? "!" : "✓"}
                    </span>
                  </div>
                );
              })}
            </div>
            {!mapping.includes("name") ? <Notice tone="error" title="Choose the business name column">Every row needs a name to import.</Notice> : null}
            {mapping.includes("name") && !mapping.includes("address") && !mapping.includes("latitude") ? (
              <Notice title="No address column">Rows need an address or coordinates to be placed on the map; without one they&apos;ll be skipped.</Notice>
            ) : null}
            {w.invalidPhone.length ? <Notice title={`${pluralize(w.invalidPhone.length, "row has an invalid phone number", "rows have invalid phone numbers")}`}>They&apos;ll import without a phone. {rowList(w.invalidPhone)}.</Notice> : null}
            {w.invalidWebsite.length ? <Notice title={`${pluralize(w.invalidWebsite.length, "row has an invalid website", "rows have invalid websites")}`}>They&apos;ll import without a website. {rowList(w.invalidWebsite)}.</Notice> : null}
            {w.invalidEmail.length ? <Notice title={`${pluralize(w.invalidEmail.length, "row has an invalid email", "rows have invalid emails")}`}>The contact imports without an email. {rowList(w.invalidEmail)}.</Notice> : null}
            {w.badCoordinates.length ? <Notice title={`${pluralize(w.badCoordinates.length, "row has unusable coordinates", "rows have unusable coordinates")}`}>They&apos;ll be located from the address instead. {rowList(w.badCoordinates)}.</Notice> : null}
            {built.skipped.length && mapping.includes("name") ? (
              <Notice title={`${pluralize(built.skipped.length, "row", "rows")} will be skipped`}>
                Missing a name or address. {rowList(built.skipped.map((s) => s.row))}. You can download them at the end.
              </Notice>
            ) : null}
          </>
        ) : null}

        {step === "Dupes" && plan ? (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Duplicates</h2>
              <p className="text-[13.5px] text-muted-foreground">
                {matches.length
                  ? `${pluralize(matches.length, "row matches a business", "rows match businesses")} you already have. Merging only fills in fields that are empty; nothing you've entered is overwritten.`
                  : "None of these rows match businesses you already have."}
              </p>
            </div>
            {matches.length ? (
              <ul className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
                {matches.map((m) => {
                  const skip = skipMatches.has(m.row);
                  return (
                    <li key={m.row} className="flex items-center gap-3 border-b border-elevated px-3.5 py-2.5 last:border-b-0">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-body font-medium">{m.business.name}</span>
                        <span className="truncate text-meta text-subtle">
                          Row {m.row} → {m.existing.name} · {MATCH_LABEL[m.by]}
                        </span>
                      </span>
                      <span role="radiogroup" aria-label={`Row ${m.row}`} className="flex flex-none gap-[3px] rounded-md border border-border bg-background p-[3px]">
                        {(["Merge", "Skip"] as const).map((opt) => {
                          const on = (opt === "Skip") === skip;
                          return (
                            <button
                              key={opt}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() =>
                                setSkipMatches((s) => {
                                  const n = new Set(s);
                                  if (opt === "Skip") n.add(m.row);
                                  else n.delete(m.row);
                                  return n;
                                })
                              }
                              className={cn("h-7 rounded-[6px] px-2.5 text-[12.5px]", on ? "bg-elevated font-semibold" : "font-medium text-muted-foreground")}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {plan.duplicates.length ? (
              <Notice title={`${pluralize(plan.duplicates.length, "row repeats", "rows repeat")} an earlier row in this file`}>Only the first copy imports. {rowList(plan.duplicates.map((d) => d.row))}.</Notice>
            ) : null}
          </>
        ) : null}

        {step === "Confirm" && file && plan ? (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Ready to import</h2>
              <p className="text-[13.5px] text-muted-foreground">
                {file.name} · {pluralize(file.rows.length, "row")}
              </p>
            </div>
            <SummaryCard
              items={[
                { color: "var(--success)", label: "New prospects", value: toImport.filter((p) => p.action === "create").length },
                { color: "var(--stage-contacted)", label: "Merged into existing", value: toImport.filter((p) => p.action === "update").length },
                { color: "var(--destructive)", label: "Skipped", value: allSkipped.length, note: skipReasons(allSkipped) },
              ]}
            />
            {(() => {
              const needLocation = toImport.filter((p) => p.business.latitude == null).length;
              return needLocation ? (
                <p className="text-[13px] leading-[1.45] text-muted-foreground">
                  {pluralize(needLocation, "business needs", "businesses need")} a map location from {needLocation === 1 ? "its" : "their"} address. If addresses can&apos;t be located they still import and show in Prospects, just not on the map.
                </p>
              ) : null;
            })()}
            {submitError ? <Notice tone="error" title="Import failed">{submitError}</Notice> : null}
            {pending ? <p className="text-[13px] text-muted-foreground">Importing{toImport.length > 50 ? " and locating addresses. This can take a minute" : ""}…</p> : null}
          </>
        ) : null}

        {step === "Done" && result && file ? (
          <div className="flex flex-col gap-7 pt-10">
            <div className="flex flex-col items-center gap-3.5 text-center">
              <span className="flex size-14 items-center justify-center rounded-[16px] border border-primary/35 bg-primary/12 text-primary">
                <Check className="size-6" strokeWidth={2.5} aria-hidden />
              </span>
              <div className="flex flex-col gap-1.5">
                <div className="text-[36px] font-semibold tracking-[-0.035em] tnum">{result.created.toLocaleString()}</div>
                <div className="text-[16px] font-medium">{result.created === 1 ? "business" : "businesses"} added{city ? ` to ${city}` : ""}</div>
                <div className="text-[13.5px] text-muted-foreground">
                  From {file.name} · {pluralize(file.rows.length, "row")}
                </div>
              </div>
            </div>
            <SummaryCard
              items={[
                { color: "var(--success)", label: "Imported as new prospects", value: result.created },
                { color: "var(--stage-contacted)", label: "Merged into existing records", value: result.merged },
                { color: "var(--destructive)", label: "Skipped", value: result.skipped, note: skipReasons(allSkipped) },
              ]}
            />
            {result.unlocated ? (
              <Notice title={`${pluralize(result.unlocated, "business isn't", "businesses aren't")} on the map yet`}>
                Their addresses couldn&apos;t be located{result.located ? "" : " (address lookup isn't set up)"}. They&apos;re in Prospects and can be placed later.
              </Notice>
            ) : null}
            {result.skipped ? (
              <button type="button" onClick={downloadSkipped} className="flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-primary hover:text-primary-hover">
                <Download className="size-4" strokeWidth={1.75} aria-hidden />
                Download skipped rows (.csv)
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {action || step === "Done" ? (
        <div className="sticky bg-background pt-3 pb-4" style={{ bottom: "calc(var(--nav-height) + var(--safe-bottom))" }}>
          {step === "Done" ? (
            <div className="flex flex-col gap-2">
              <Button asChild variant="primary" size="xl">
                <Link href="/map">
                  <MapIcon className="size-[18px]" strokeWidth={2} aria-hidden />
                  See them on the map
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/prospects">Go to prospects</Link>
              </Button>
            </div>
          ) : action ? (
            <div className="flex gap-2">
              {back[step] ? (
                <Button variant="secondary" size="xl" className="w-24" onClick={() => setStep(back[step]!)} disabled={pending}>
                  Back
                </Button>
              ) : null}
              <Button variant="primary" size="xl" className="flex-1" onClick={action.onClick} disabled={action.disabled} pending={pending} pendingLabel="Importing">
                {action.label}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function skipReasons(skipped: Skipped[]): string | undefined {
  if (!skipped.length) return undefined;
  const counts = new Map<string, number>();
  for (const s of skipped) {
    const key = s.reason.startsWith("Duplicate of") ? "Repeated in file" : s.reason.startsWith("Already have") ? "Already in your prospects" : s.reason;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([r, n]) => (counts.size > 1 ? `${r} (${n})` : r)).join(", ");
}

function SummaryCard({ items }: { items: { color: string; label: string; value: number; note?: string }[] }) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card">
      {items.map((it) => (
        <div key={it.label} className="flex items-center gap-3 border-b border-elevated p-3.5 last:border-b-0">
          <span className="size-2 flex-none rounded-full" style={{ background: it.color }} aria-hidden />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-body">{it.label}</span>
            {it.note && it.value ? <span className="text-meta text-subtle">{it.note}</span> : null}
          </span>
          <span className="font-mono text-body font-medium tnum">{it.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}
