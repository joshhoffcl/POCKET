import type { SpacePerson } from "./types";

/** The name to show for whoever a record belongs to. People who left keep theirs; deleted accounts have none. */
export function nameOf(people: Map<string, SpacePerson>, id: string | null): string {
  const person = people.get(id ?? "");
  return person?.isMe ? "You" : (person?.full_name ?? "Former member");
}
