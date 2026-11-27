import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { Rail } from "@/components/layout/rail";
import { Toaster } from "@/components/ui/toaster";
import { Providers } from "@/components/layout/providers";
import { getDueTaskCount } from "@/features/settings/queries";
import { getUser } from "@/lib/supabase/server";

/** Authenticated shell: desktop rail + mobile tab bar around every app screen. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const taskCount = await getDueTaskCount();
  return (
    <Providers>
      <div className="flex min-h-dvh">
        <Suspense>
          <Rail taskCount={taskCount} />
        </Suspense>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      <Suspense>
        <BottomNav taskCount={taskCount} />
      </Suspense>
      <Toaster />
    </Providers>
  );
}
