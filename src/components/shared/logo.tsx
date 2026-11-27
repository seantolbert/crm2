/** Fieldwork mark (1a): a route between two stops, on a mint tile. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <div
      className="flex flex-none items-center justify-center bg-primary text-primary-foreground"
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
      aria-hidden
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="19" r="2.5" />
        <path d="M8.5 19h8a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16" />
        <circle cx="18" cy="5" r="2.5" />
      </svg>
    </div>
  );
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      <span className="text-[26px] font-semibold tracking-[-0.03em]">fieldwork</span>
    </div>
  );
}
