import { Archive } from "lucide-react";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { Skeleton } from "@/components/ui/skeleton";
import { SpaceActions } from "@/features/spaces/components/space-actions";
import { SpaceTabs } from "@/features/spaces/components/space-tabs";
import { getCoverUrl, getSpace } from "@/features/spaces/data";
import { spaceRoles, spaceTypes } from "@/features/spaces/schemas";
import { formatDate } from "@/lib/dates";

export default function SpaceLayout({ params, children }: LayoutProps<"/spaces/[id]">) {
  return (
    <div className="space-y-5">
      <BackLink href="/spaces">Shared Spaces</BackLink>
      <Suspense fallback={<Skeleton className="h-28 rounded-2xl" />}>
        <SpaceHeader params={params} />
      </Suspense>
      {children}
    </div>
  );
}

const articles = { owner: "the", admin: "an", member: "a", viewer: "a" };

/** Shows nothing for a space the user isn't in. The page below says that it wasn't found. */
async function SpaceHeader({ params }: Pick<LayoutProps<"/spaces/[id]">, "params">) {
  const space = await getSpace((await params).id);
  if (!space) return null;
  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{space.name}</h1>
          <p className="text-sm text-muted-foreground">
            {spaceTypes[space.type]}. You’re {articles[space.my_role]} {spaceRoles[space.my_role].toLowerCase()}.
          </p>
        </div>
        <SpaceActions space={{ ...space, coverUrl: await getCoverUrl(space) }} />
      </header>
      {space.archived_at && (
        <p className="flex items-start gap-2.5 rounded-xl bg-card px-4 py-3 text-sm">
          <Archive aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            Archived {formatDate(space.archived_at)}. Everything here is read-only
            {space.my_role === "owner" ? " until you restore it." : " until its owner restores it."}
          </span>
        </p>
      )}
      <SpaceTabs spaceId={space.id} />
    </>
  );
}
