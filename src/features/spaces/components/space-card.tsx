import Image from "next/image";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { spaceTypes } from "../schemas";
import type { SpacePerson, SpaceWithCover } from "../types";
import { SpaceIcon } from "./space-icon";

const SHOWN_PEOPLE = 4;

export function SpaceCard({ space, people }: { space: SpaceWithCover; people: SpacePerson[] }) {
  const active = people.filter((person) => person.status === "active");
  const owner = active.find((person) => person.role === "owner");
  return (
    <li className="relative flex gap-4 rounded-2xl bg-card p-5 transition-colors hover:bg-card/70">
      {space.coverUrl ? (
        <Image
          src={space.coverUrl}
          alt=""
          width={44}
          height={44}
          unoptimized
          className="size-11 shrink-0 rounded-full object-cover"
        />
      ) : (
        <SpaceIcon type={space.type} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-medium wrap-anywhere">
              <Link
                href={`/spaces/${space.id}`}
                className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
              >
                {space.name}
              </Link>
            </h3>
            <p className="text-[0.8125rem] text-muted-foreground">
              {spaceTypes[space.type]}, {memberCount(space.member_count)}
            </p>
          </div>
          <div className="flex shrink-0 -space-x-1">
            {active.slice(0, SHOWN_PEOPLE).map((person) => (
              <Avatar
                key={person.user_id}
                name={person.full_name}
                photoUrl={person.photoUrl}
                className="size-7 text-[0.625rem] ring-2 ring-card"
              />
            ))}
          </div>
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Saved together</dt>
            <dd className="font-medium tabular-nums">{formatMoney(space.saved, space.currency)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Active goals</dt>
            <dd className="font-medium tabular-nums">{space.active_goals}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Spent this month</dt>
            <dd className="font-medium tabular-nums">{formatMoney(space.spent_this_month, space.currency)}</dd>
          </div>
        </dl>
        <p className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-[0.8125rem] text-muted-foreground">
          <span className="wrap-anywhere">Owner: {owner?.isMe ? "you" : (owner?.full_name ?? "none")}</span>
          <span>Created {formatDate(space.created_at)}</span>
        </p>
      </div>
    </li>
  );
}

export const memberCount = (count: number) => (count === 1 ? "1 member" : `${count} members`);
