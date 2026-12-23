import { SearchX, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { MyInvitations } from "@/features/spaces/components/my-invitations";
import { NewSpaceButton } from "@/features/spaces/components/new-space-button";
import { SpaceCard } from "@/features/spaces/components/space-card";
import { getAllPeople, getMyInvitations, getSpaces } from "@/features/spaces/data";
import { spaceFilterSchema, spaceTypes } from "@/features/spaces/schemas";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shared Spaces" };

export default function SpacesPage({ searchParams }: PageProps<"/spaces">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Shared Spaces"
        description="Save, spend and split with other people."
        action={<NewSpaceButton />}
      />
      <Suspense fallback={<ListSkeleton />}>
        <Spaces searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Spaces({ searchParams }: Pick<PageProps<"/spaces">, "searchParams">) {
  const filters = spaceFilterSchema.parse(await searchParams);
  const [spaces, people, invitations] = await Promise.all([getSpaces(filters), getAllPeople(), getMyInvitations()]);
  const peopleBySpace = Map.groupBy(people, (person) => person.space_id);
  const groups = [
    { title: "My spaces", spaces: spaces.filter((space) => space.my_role === "owner") },
    { title: "Joined spaces", spaces: spaces.filter((space) => space.my_role !== "owner") },
  ].filter((group) => group.spaces.length > 0);

  return (
    <>
      {invitations.length > 0 && (
        <section aria-label="Pending invitations" className="space-y-3">
          <h2 className="text-base font-semibold">Pending invitations</h2>
          <MyInvitations invitations={invitations} />
        </section>
      )}
      <FilterForm label="Filter spaces" className="grid grid-cols-2 gap-3 lg:grid-cols-[16rem_1fr_13rem]">
        <div className="col-span-2 lg:col-span-1">
          <ChoiceField
            name="status"
            label="Status"
            hideLabel
            defaultValue={filters.status}
            choices={[
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
            ]}
          />
        </div>
        <TextField type="search" name="q" label="Search spaces" hideLabel placeholder="Search spaces" defaultValue={filters.q} />
        <SelectField
          name="type"
          label="Type"
          hideLabel
          defaultValue={filters.type}
          options={[
            { value: "", label: "All types" },
            ...Object.entries(spaceTypes).map(([value, label]) => ({ value, label })),
          ]}
        />
      </FilterForm>
      {groups.map(({ title, spaces }) => (
        <section key={title} aria-label={title} className="space-y-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <ul className="grid gap-4 lg:grid-cols-2">
            {spaces.map((space) => (
              <SpaceCard key={space.id} space={space} people={peopleBySpace.get(space.id) ?? []} />
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && (
        <div className="rounded-2xl bg-card">
          {filters.q || filters.type ? (
            <EmptyState icon={SearchX} title="No spaces match" description="Try a different name or type.">
              <Link href="/spaces" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                Clear filters
              </Link>
            </EmptyState>
          ) : filters.status === "archived" ? (
            <EmptyState
              icon={Users}
              title="No archived spaces"
              description="Spaces their owner archives are kept here with their history."
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No Shared Spaces yet"
              description="Create one for your family, a trip or a shared home, then invite people to it."
            />
          )}
        </div>
      )}
    </>
  );
}
