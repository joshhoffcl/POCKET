import { useId } from "react";

/** The logo's pocket, repeated: one balance shared out between purposes. */
const pockets = [
  { label: "Bills", level: 0.85, color: "fill-split-1" },
  { label: "Groceries", level: 0.6, color: "fill-split-2" },
  { label: "Baguio trip", level: 0.42, color: "fill-split-3" },
  { label: "Emergencies", level: 0.7, color: "fill-split-1" },
];
const HEIGHT = 15.5;
const OUTLINE = `M0 0h16v7.5a8 8 0 0 1-16 0Z`;

export function FilledPockets({ className }: { className?: string }) {
  const id = useId();
  return (
    <div aria-hidden="true" className={className}>
      <ul className="grid grid-cols-4 gap-5">
        {pockets.map(({ label, level, color }, index) => (
          <li key={label}>
            <svg viewBox={`0 0 16 ${HEIGHT}`} className="w-full">
              <clipPath id={`${id}-${index}`}>
                <path d={OUTLINE} />
              </clipPath>
              <g clipPath={`url(#${id}-${index})`}>
                <rect width="16" height={HEIGHT} className="fill-feature-foreground/10" />
                <rect
                  y={HEIGHT * (1 - level)}
                  width="16"
                  height={HEIGHT * level}
                  className={`animate-in ease-[cubic-bezier(0.22,1,0.36,1)] fill-mode-both duration-1000 [transform-box:fill-box] slide-in-from-bottom ${color}`}
                  style={{ animationDelay: `${index * 120}ms` }}
                />
                <path d="M0 3.5c4 3 12 3 16 0" fill="none" strokeWidth="1.5" className="stroke-feature" />
              </g>
            </svg>
            <p className="mt-3 text-center text-sm text-feature-muted">{label}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
