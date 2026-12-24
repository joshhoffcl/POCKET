import { formatPeso } from "@/lib/money";

/** An example payday shared out between purposes, in centavos, largest first. */
const pockets = [
  { label: "Bills", amount: 1_200_000 },
  { label: "Groceries", amount: 800_000 },
  { label: "Emergencies", amount: 750_000 },
  { label: "International trip", amount: 450_000 },
];
const payday = pockets.reduce((sum, { amount }) => sum + amount, 0);

export function FilledPockets() {
  return (
    <div aria-hidden="true">
      <p className="text-sm text-brand-mint">Example payday</p>
      <p className="mt-1 text-4xl font-semibold tracking-tight">{formatPeso(payday)}</p>
      <ul className="mt-10 grid grid-cols-4 items-end gap-5 text-sm">
        {pockets.map(({ label, amount }, index) => (
          <li key={label}>
            <p className="text-brand-mint">{label}</p>
            <p className="font-medium tabular-nums">{formatPeso(amount)}</p>
            <div className="mt-3 flex aspect-4/5 flex-col bg-brand-soft-white/10 [clip-path:polygon(0_0,100%_0,100%_87%,84%_100%,16%_100%,0_87%)]">
              <div className="h-1/8 border-b-2 border-dashed border-brand-mint/50" />
              <div className="flex flex-1 items-end">
                <div
                  className="w-full animate-in bg-brand-mint ease-[cubic-bezier(0.22,1,0.36,1)] fill-mode-both duration-1000 slide-in-from-bottom"
                  style={{ height: `${(amount / pockets[0].amount) * 100}%`, animationDelay: `${index * 120}ms` }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
