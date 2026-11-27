import { scoreColor } from "./site-badge";

/** 64px website score ring (1d). */
export function ScoreRing({ score }: { score: number }) {
  const r = 27;
  const c = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, score)) / 100) * c;
  return (
    <div className="relative size-16 flex-none" role="img" aria-label={`Website score ${score} out of 100`}>
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--elevated)" strokeWidth="5" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={scoreColor(score)}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${c}`}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[19px] font-semibold tracking-[-0.02em] tnum">{score}</span>
        <span className="-mt-0.5 text-[9.5px] text-subtle">/ 100</span>
      </div>
    </div>
  );
}
