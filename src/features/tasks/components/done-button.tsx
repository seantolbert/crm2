"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { Spinner } from "@/components/ui/spinner";
import { completeTask, reopenTask } from "../actions";

/** Mint "Done" text action (1d next-task card). Confirms only after the write succeeds. */
export function DoneButton({ taskId, title }: { taskId: string; title: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await completeTask(taskId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`Done · ${title}`, {
            action: { label: "Undo", onClick: () => void reopenTask(taskId).then((r) => !r.ok && toast.error(r.error)) },
          });
        })
      }
      className="flex min-h-11 min-w-11 items-center justify-end text-[13px] font-semibold text-primary hover:text-primary-hover disabled:opacity-60"
    >
      {pending ? <Spinner tone="light" /> : "Done"}
    </button>
  );
}
