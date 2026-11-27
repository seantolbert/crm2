"use client";
import { CalendarDays, Check, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { PRIORITY_LABEL, PRIORITIES, TASK_TYPE_LABEL, TASK_TYPES, type Priority, type TaskType } from "@/config/domain";
import type { TaskItem } from "@/features/dashboard/queries";
import { completeTask, deleteTask, reopenTask, saveTask } from "../actions";
import { dayFromToday, dueFields, dueInstant } from "../logic";
import type { BusinessOption } from "../queries";

const PRESETS = [
  { label: "Today", days: 0 },
  { label: "Tomorrow", days: 1 },
  { label: "Next week", days: 7 },
  { label: "None", days: null },
] as const;

type Draft = {
  title: string;
  type: TaskType;
  day: string;
  time: string;
  priority: Priority | "none";
  businessId: string | null;
  description: string;
};

function BusinessPicker({ value, onChange, options }: { value: string | null; onChange: (id: string | null) => void; options: BusinessOption[] }) {
  const [q, setQ] = useState("");
  const selected = value ? options.find((o) => o.id === value) : null;
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => o.name.toLowerCase().includes(t)).slice(0, 6) : [];
  }, [q, options]);
  if (selected)
    return (
      <div className="flex h-11 items-center gap-2 rounded-md border border-border bg-card pr-1 pl-3">
        <span className="min-w-0 flex-1 truncate text-body font-medium">
          {selected.name}
          {selected.city ? <span className="font-normal text-subtle"> · {selected.city}</span> : null}
        </span>
        <button type="button" onClick={() => onChange(null)} aria-label="Remove business" className="flex size-9 items-center justify-center text-subtle hover:text-foreground">
          <X className="size-4" strokeWidth={1.75} />
        </button>
      </div>
    );
  return (
    <div>
      <span className="relative flex items-center">
        <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-subtle" strokeWidth={1.75} />
        <Input id="task-business" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your businesses (optional)" className="pl-9" autoComplete="off" />
      </span>
      {matches.length ? (
        <ul className="mt-1 overflow-hidden rounded-md border border-border bg-card">
          {matches.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(o.id);
                  setQ("");
                }}
                className="flex w-full items-baseline gap-1.5 border-b border-divider px-3 py-2.5 text-left text-body last:border-b-0 hover:bg-elevated"
              >
                <span className="truncate font-medium">{o.name}</span>
                {o.city ? <span className="flex-none text-meta text-subtle">{o.city}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Add / edit task sheet, opened by `?new=1` (optionally `&business=<id>`) or `?edit=<id>`.
 * Due dates are a day plus an optional time in the user's zone (9:00 when left blank).
 */
export function TaskSheet({ task, businesses, tz }: { task: TaskItem | null; businesses: BusinessOption[]; tz: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const isNew = params.get("new") === "1";
  const open = isNew || !!task;
  const close = () => {
    const next = new URLSearchParams(params);
    ["new", "edit", "business"].forEach((k) => next.delete(k));
    const qs = next.toString();
    router.replace(qs ? `/tasks?${qs}` : "/tasks", { scroll: false });
  };

  const initial = (): Draft => {
    const due = dueFields(task?.dueAt ?? null, tz);
    return {
      title: task?.title ?? "",
      type: (task?.taskType as TaskType) ?? "follow_up",
      day: task ? due.day : dayFromToday(1, tz),
      time: due.time === "09:00" ? "" : due.time,
      priority: (task?.priority as Priority | null) ?? "none",
      businessId: task?.businessId ?? params.get("business"),
      description: task?.description ?? "",
    };
  };
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const openKey = `${isNew}:${task?.id ?? ""}`;
  const [seenKey, setSeenKey] = useState(openKey);
  if (seenKey !== openKey) {
    setSeenKey(openKey);
    setDraft(initial());
    setError(null);
  }
  const [pending, start] = useTransition();
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveTask({
        id: task?.id,
        title: draft.title,
        task_type: draft.type,
        due_at: dueInstant(draft.day, draft.time, tz),
        priority: draft.priority === "none" ? null : draft.priority,
        business_id: draft.businessId,
        // A deal belongs to one business; keep it only while the business is unchanged.
        deal_id: task?.dealId && task.businessId === draft.businessId ? task.dealId : null,
        description: draft.description,
      });
      if (!res.ok) return setError(res.fieldErrors?.title ?? res.error);
      close();
      toast.success(task ? "Task saved" : "Task added");
    });

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string, undo?: () => Promise<unknown>) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error ?? "Couldn't save.");
      close();
      toast.success(done, undo ? { action: { label: "Undo", onClick: () => void undo() } } : undefined);
    });

  const completed = task?.status === "completed";
  const presetActive = (days: number | null) => (days == null ? draft.day === "" : draft.day === dayFromToday(days, tz));

  return (
    <Sheet open={open} onOpenChange={(o) => !o && !pending && close()} title={task ? "Edit task" : "New task"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sheet font-semibold tracking-[-0.015em]">{task ? "Edit task" : "New task"}</h2>
            <button type="button" onClick={close} disabled={pending} className="text-[15px] text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          </div>

          <Field label="Task" htmlFor="task-title" error={error ?? undefined}>
            <Input
              id="task-title"
              value={draft.title}
              maxLength={200}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="Send proposal, call back, drop off samples…"
              aria-invalid={!!error || undefined}
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Due" htmlFor="task-day">
              <span className="relative flex items-center">
                <input
                  id="task-day"
                  type="date"
                  value={draft.day}
                  onChange={(e) => set({ day: e.target.value })}
                  className="h-11 w-full appearance-none rounded-md border border-border bg-elevated pr-9 pl-3 text-body font-medium text-foreground outline-none focus-visible:border-primary [&::-webkit-calendar-picker-indicator]:opacity-0"
                />
                <CalendarDays aria-hidden className="pointer-events-none absolute right-3 size-[15px] text-subtle" strokeWidth={1.75} />
              </span>
            </Field>
            <Field label="Time" htmlFor="task-time" hint={draft.day && !draft.time ? "9:00 AM if blank" : undefined}>
              <input
                id="task-time"
                type="time"
                value={draft.time}
                disabled={!draft.day}
                onChange={(e) => set({ time: e.target.value })}
                className="h-11 w-full appearance-none rounded-md border border-border bg-elevated px-3 text-body font-medium text-foreground outline-none focus-visible:border-primary disabled:opacity-50"
              />
            </Field>
          </div>
          <div role="group" aria-label="Due date presets" className="-mt-2 flex gap-1.5">
            {PRESETS.map((p) => (
              <Chip key={p.label} size="sm" selected={presetActive(p.days)} onClick={() => set({ day: p.days == null ? "" : dayFromToday(p.days, tz), ...(p.days == null ? { time: "" } : {}) })}>
                {p.label}
              </Chip>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Type" htmlFor="task-type">
              <NativeSelect id="task-type" value={draft.type} onChange={(e) => set({ type: e.target.value as TaskType })}>
                {TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TASK_TYPE_LABEL[t]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-label font-medium text-muted-foreground">Priority</span>
              <Segmented
                label="Priority"
                value={draft.priority}
                onChange={(priority) => set({ priority })}
                options={[{ value: "none" as const, label: "–" }, ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p][0]! }))]}
                className="[&_button]:h-[36px]"
              />
            </div>
          </div>

          <Field label="Business" htmlFor="task-business">
            <BusinessPicker value={draft.businessId} onChange={(businessId) => set({ businessId })} options={businesses} />
          </Field>

          <Field label="Notes" htmlFor="task-notes">
            <Textarea id="task-notes" value={draft.description} maxLength={5000} onChange={(e) => set({ description: e.target.value })} placeholder="Optional" />
          </Field>

          {task ? (
            <div className="flex gap-2">
              {completed ? (
                <Button type="button" variant="secondary" className="flex-1" disabled={pending} onClick={() => act(() => reopenTask(task.id), "Reopened")}>
                  <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden />
                  Reopen
                </Button>
              ) : (
                <Button type="button" variant="secondary" className="flex-1" disabled={pending} onClick={() => act(() => completeTask(task.id), `Done · ${task.title}`, () => reopenTask(task.id))}>
                  <Check className="size-4" strokeWidth={2} aria-hidden />
                  Mark done
                </Button>
              )}
              <Button type="button" variant="destructive" className="flex-1" disabled={pending} onClick={() => act(() => deleteTask(task.id), "Task deleted")}>
                <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
                Delete
              </Button>
            </div>
          ) : null}
        </div>
        <div className="flex-none border-t border-divider px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
          <Button type="submit" variant="primary" size="xl" className="w-full" pending={pending} pendingLabel="Saving">
            {task ? "Save task" : "Add task"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
