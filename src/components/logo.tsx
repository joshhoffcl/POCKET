import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path d="M8 9h16v7.5a8 8 0 0 1-16 0Z" className="fill-primary-foreground" />
      <path
        d="M8 12.5c4 3 12 3 16 0"
        fill="none"
        strokeWidth="2"
        className="stroke-primary"
      />
    </svg>
  );
}
