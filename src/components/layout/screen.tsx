import { cn } from "@/lib/utils/cn";

/**
 * Screen container: 20px gutters, safe-area top (replaces the design's 47px status bar),
 * room for the tab bar at the bottom, centered column on desktop.
 */
export function Screen({ children, className, bare }: { children: React.ReactNode; className?: string; bare?: boolean }) {
  return (
    <main
      className={cn("mx-auto w-full max-w-[560px] lg:max-w-[880px]", !bare && "px-5 pb-nav lg:px-8 lg:pb-12", className)}
      style={{ paddingTop: bare ? undefined : "calc(var(--safe-top) + 8px)" }}
    >
      {children}
    </main>
  );
}
