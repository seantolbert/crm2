import { SearchX } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";

export default function NotFound() {
  return (
    <Screen>
      <EmptyState className="mt-16" icon={SearchX} title="Not found" body="This record doesn't exist or isn't yours." action={{ label: "Go to prospects", href: "/prospects" }} />
    </Screen>
  );
}
