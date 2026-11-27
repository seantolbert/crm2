import { ListChecks, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/section";
import { getSettings } from "@/features/settings/queries";
import { TaskRow } from "@/features/tasks/components/task-row";
import { TaskSheet } from "@/features/tasks/components/task-sheet";
import { DUE_GROUP_LABEL, groupByDue } from "@/features/tasks/logic";
import { getBusinessOptions, getDoneTasks, getOpenTasks, getTask } from "@/features/tasks/queries";
import { cn } from "@/lib/utils/cn";
import { uuid } from "@/lib/validation/action";

export const metadata: Metadata = { title: "Tasks" };

/** Tasks: open work grouped by due day, or the last 30 days of done. `?edit=` / `?new=1` open the sheet. */
export default async function TasksPage(props: PageProps<"/tasks">) {
  const search = await props.searchParams;
  const view = search.view === "done" ? "done" : "open";
  const editId = typeof search.edit === "string" && uuid.safeParse(search.edit).success ? search.edit : null;
  const sheetOpen = !!editId || search.new === "1";
  const [open, done, editing, businesses, settings] = await Promise.all([
    getOpenTasks(),
    view === "done" ? getDoneTasks() : Promise.resolve([]),
    editId ? getTask(editId) : Promise.resolve(null),
    sheetOpen ? getBusinessOptions() : Promise.resolve([]),
    getSettings(),
  ]);
  const tz = settings.timezone;
  const groups = groupByDue(open, tz);
  const editHref = (id: string) => `/tasks?${view === "done" ? "view=done&" : ""}edit=${id}`;

  return (
    <Screen className="lg:max-w-[640px]">
      <div className="flex flex-col gap-4">
        <header className="flex items-center justify-between">
          <h1 className="flex items-baseline gap-2">
            <span className="text-page font-semibold tracking-[-0.025em]">Tasks</span>
            <span className="font-mono text-body font-medium text-subtle tnum">{open.length}</span>
          </h1>
          <Link
            href={`/tasks?${view === "done" ? "view=done&" : ""}new=1`}
            aria-label="New task"
            className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover"
          >
            <Plus className="size-5" strokeWidth={2} />
          </Link>
        </header>

        <nav aria-label="Task view" className="flex gap-[3px] rounded-md border border-border bg-background p-[3px]">
          {(["open", "done"] as const).map((v) => (
            <Link
              key={v}
              href={v === "done" ? "/tasks?view=done" : "/tasks"}
              aria-current={view === v ? "page" : undefined}
              className={cn(
                "flex h-[34px] flex-1 items-center justify-center rounded-[7px] text-[13.5px] transition-colors",
                view === v ? "bg-elevated font-semibold" : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {v === "open" ? "Open" : "Done"}
            </Link>
          ))}
        </nav>

        {view === "open" ? (
          groups.length ? (
            groups.map((g) => (
              <Section
                key={g.group}
                title={DUE_GROUP_LABEL[g.group]}
                action={<span className={cn("font-mono text-[13px] tnum", g.group === "overdue" ? "text-destructive" : "text-subtle")}>{g.items.length}</span>}
                className="gap-1"
              >
                <div className="flex flex-col">
                  {g.items.map((t) => (
                    <TaskRow key={t.id} task={t} tz={tz} compact href={editHref(t.id)} />
                  ))}
                </div>
              </Section>
            ))
          ) : (
            <EmptyState icon={ListChecks} title="Nothing to do" body="Follow-ups you set when logging visits land here." action={{ label: "New task", href: "/tasks?new=1" }} />
          )
        ) : done.length ? (
          <Section title="Last 30 days" action={<span className="font-mono text-[13px] text-subtle tnum">{done.length}</span>} className="gap-1">
            <div className="flex flex-col">
              {done.map((t) => (
                <TaskRow key={t.id} task={t} tz={tz} compact href={editHref(t.id)} />
              ))}
            </div>
          </Section>
        ) : (
          <EmptyState icon={ListChecks} title="Nothing done yet" body="Completed tasks from the last 30 days show here." />
        )}
      </div>
      <TaskSheet task={editing} businesses={businesses} tz={tz} />
    </Screen>
  );
}
