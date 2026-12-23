import Image from "next/image";
import { initials } from "@/features/profile/photo";
import { cn } from "@/lib/utils";

/** A person's photo, or their initials. Decorative: put their name in text beside it. */
export function Avatar({ name, photoUrl, className }: { name: string; photoUrl: string | null; className?: string }) {
  const shape = cn("size-10 shrink-0 rounded-full", className);
  return photoUrl ? (
    <Image src={photoUrl} alt="" width={40} height={40} unoptimized className={cn(shape, "object-cover")} />
  ) : (
    <span aria-hidden="true" className={cn(shape, "grid place-items-center bg-accent text-xs font-semibold")}>
      {initials(name)}
    </span>
  );
}
