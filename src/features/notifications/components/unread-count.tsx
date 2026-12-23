import { cn } from "@/lib/utils";
import { getUnreadCount } from "../data";

export async function UnreadCount({ className }: { className?: string }) {
  const count = await getUnreadCount();
  if (count === 0) return null;
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold text-primary-foreground tabular-nums",
        className,
      )}
    >
      <span>
        {count > 99 ? "99+" : count}
        <span className="sr-only"> unread</span>
      </span>
    </span>
  );
}
