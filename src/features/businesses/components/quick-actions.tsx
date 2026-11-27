"use client";
import { Globe, Navigation, PenLine, Phone, type LucideIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Stage } from "@/config/domain";
import { VisitLogger } from "@/features/interactions/components/visit-logger";
import { directionsUrl } from "@/lib/maps/geo";
import { cn } from "@/lib/utils/cn";

function Tile({ href, icon: Icon, label, external }: { href: string | null; icon: LucideIcon; label: string; external?: boolean }) {
  const cls = "flex h-16 flex-col items-center justify-center gap-[5px] rounded-lg border border-border bg-card text-label font-medium";
  if (!href)
    return (
      <span aria-disabled className={cn(cls, "text-subtle")} title={`No ${label.toLowerCase()} on file`}>
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        {label}
      </span>
    );
  return (
    <a href={href} className={cn(cls, "hover:bg-elevated")} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      {label}
    </a>
  );
}

/**
 * The 1d four-up action row. Log Visit (the one mint action on screen) opens the 1e logger.
 * `?log=1` opens it on arrival, so the map sheet and route stops can link straight to it.
 */
export function QuickActions({
  business,
  stage,
  tz,
  travelMode,
}: {
  business: { id: string; name: string; phone: string | null; website: string | null; latitude: number | null; longitude: number | null; address: string | null; city: string | null; state: string | null; googlePlaceId: string | null };
  stage: Stage;
  tz: string;
  travelMode: "walking" | "driving";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const open = search.get("log") === "1";
  const setOpen = (o: boolean) => {
    const next = new URLSearchParams(search);
    if (o) next.set("log", "1");
    else next.delete("log");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <>
      <div className="grid grid-cols-4 gap-2">
        <Tile href={business.phone ? `tel:${business.phone.replace(/[^\d+]/g, "")}` : null} icon={Phone} label="Call" />
        <Tile href={business.website} icon={Globe} label="Website" external />
        <Tile href={directionsUrl({ lat: business.latitude, lng: business.longitude, placeId: business.googlePlaceId, address: [business.address, business.city, business.state].filter(Boolean).join(", ") || null, name: business.name }, travelMode)} icon={Navigation} label="Directions" external />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-16 flex-col items-center justify-center gap-[5px] rounded-lg bg-primary text-label font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <PenLine className="size-5" strokeWidth={2} aria-hidden />
          Log Visit
        </button>
      </div>
      <VisitLogger open={open} onOpenChange={setOpen} businessId={business.id} businessName={business.name} stage={stage} tz={tz} />
    </>
  );
}
