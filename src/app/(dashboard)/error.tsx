"use client";
import { CircleAlert } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Screen>
      <EmptyState
        className="mt-16"
        icon={CircleAlert}
        title="Something went wrong"
        body="This screen couldn't load. Check your connection and try again."
        action={{ label: "Try again", onClick: reset }}
      />
    </Screen>
  );
}
