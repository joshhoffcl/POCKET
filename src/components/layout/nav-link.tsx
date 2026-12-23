"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ComponentProps, Suspense } from "react";

type NavLinkProps = ComponentProps<typeof Link> & { href: string };

/**
 * A link that marks itself as current. Style the state with `aria-[current=page]:`.
 * Pages for one record don't know their path until the request, so there the plain link shows first.
 */
export function NavLink(props: NavLinkProps) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <CurrentLink {...props} />
    </Suspense>
  );
}

function CurrentLink({ href, ...props }: NavLinkProps) {
  const pathname = usePathname();
  const isCurrent = pathname === href || pathname.startsWith(`${href}/`);
  return <Link href={href} aria-current={isCurrent ? "page" : undefined} {...props} />;
}
