import Link from "next/link";
import type { TaskItem } from "@/features/dashboard/queries";
import { cn } from "@/lib/utils/cn";
import { relativeDay, shortDay } from "@/lib/utils/dates";
import { dueGroup } from "../logic";
import { DoneButton } from "./done-button";

/** Overdue by calendar day in the user's zone (matches the dashboard's "overdue" count). */
export const isOverdue = (task: TaskItem, tz: string, now = new Date()) =>
  task.status !== "completed" && task.status !== "cancelled" && dueGroup(task.dueAt, tz, now) === "overdue";

export function taskTone(task: TaskItem, tz: string, now = new Date()): string {
  if (task.status === "completed") return "var(--success)";
  if (isOverdue(task, tz, now)) return "var(--destructive)";
  if (task.priority === "high") return "var(--warning)";
  return "var(--muted-foreground)";
}

/**
 * Task row from the 1d next-task card: status dot, bold title, muted due date, mint Done.
 * `compact` renders as a list row (dashboard) instead of a card.
 */
export function TaskRow({ task, tz, compact, href }: { task: TaskItem; tz: string; compact?: boolean; href?: string }) {
  const due = task.dueAt ? new Date(task.dueAt) : null;
  const overdue = isOverdue(task, tz);
  const link = href ?? (task.businessId ? `/prospects/${task.businessId}` : `/tasks?edit=${task.id}`);
  return (
    <div className={cn("flex items-center gap-2.5", compact ? "border-b border-divider py-1 last:border-b-0" : "rounded-lg border border-border bg-card py-1 pr-3.5 pl-3.5")}>
      <span aria-hidden className="size-1.5 flex-none rounded-full" style={{ background: taskTone(task, tz) }} />
      <Link href={link} className="min-w-0 flex-1 py-2 text-[13.5px] leading-[1.4]">
        <span className={cn("font-semibold", task.status === "completed" && "text-muted-foreground line-through")}>{task.title}</span>{" "}
        <span className={overdue ? "text-destructive" : "text-muted-foreground"}>
          {task.businessName && compact ? `· ${task.businessName} ` : ""}
          {due ? `· ${overdue ? `overdue, ${relativeDay(due, tz)}` : compact ? relativeDay(due, tz) : `due ${shortDay(due, tz)}`}` : ""}
        </span>
      </Link>
      {task.status !== "completed" ? <DoneButton taskId={task.id} title={task.title} /> : null}
    </div>
  );
}
