import { Avatar } from "@/components/avatar";
import { formatDate } from "@/lib/dates";
import { spaceRoles } from "../schemas";
import type { SpacePerson, SpaceSummary } from "../types";
import { MemberActions } from "./member-actions";

const endings = { removed: "Removed", left: "Left" };

/** With `space`, each row gets the actions the signed-in user has over that person. */
export function MemberList({ people, space }: { people: SpacePerson[]; space?: SpaceSummary }) {
  return (
    <ul className="divide-y">
      {people.map((person) => (
        <li key={person.user_id} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
          <Avatar name={person.full_name} photoUrl={person.photoUrl} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium wrap-anywhere">
              {person.full_name}
              {person.isMe && <span className="font-normal text-muted-foreground"> (you)</span>}
            </p>
            <p className="text-[0.8125rem] text-muted-foreground">
              {person.status === "active"
                ? `Joined ${formatDate(person.joined_at)}`
                : `${endings[person.status]} ${formatDate(person.ended_at ?? person.joined_at)}`}
            </p>
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">
            {person.status === "active" ? spaceRoles[person.role] : `Was ${spaceRoles[person.role].toLowerCase()}`}
          </p>
          {space && (
            <div className="-my-2 -mr-2 w-11 shrink-0">
              <MemberActions person={person} space={space} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
