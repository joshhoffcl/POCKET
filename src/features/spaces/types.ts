import type { Currency } from "@/lib/money";
import type { SpaceRole, SpaceType } from "./schemas";

/** A row of the `shared_space_summaries` view: only spaces the signed-in user is active in. */
export type SpaceSummary = {
  id: string;
  name: string;
  type: SpaceType;
  description: string;
  currency: Currency;
  cover_path: string | null;
  archived_at: string | null;
  created_at: string;
  my_role: SpaceRole;
  /** Active members. */
  member_count: number;
  /** Held in goals that aren't archived, in integer centavos. */
  saved: number;
  active_goals: number;
  /** Expenses that weren't voided: all of them, and since the 1st of this month. */
  spent: number;
  spent_this_month: number;
  /** The signed-in user's side of the open splits. */
  i_owe: number;
  owed_to_me: number;
};

export type SpaceWithCover = SpaceSummary & { coverUrl: string | null };

/** A row of the `shared_space_people` view: someone who is or was in one of your spaces. */
export type SpacePerson = {
  space_id: string;
  user_id: string;
  full_name: string;
  avatar_path: string | null;
  role: SpaceRole;
  status: "active" | "removed" | "left";
  joined_at: string;
  ended_at: string | null;
  photoUrl: string | null;
  isMe: boolean;
};

/** An open invitation as the space's owner and admins see it. */
export type SpaceInvitation = {
  id: string;
  email: string;
  role: Exclude<SpaceRole, "owner">;
  invited_by: string | null;
  expires_at: string;
};

/** An open invitation as the invited person sees it. */
export type ReceivedInvitation = {
  id: string;
  space_name: string;
  space_type: SpaceType;
  invited_by_name: string;
  role: Exclude<SpaceRole, "owner">;
  expires_at: string;
};

/** Where an invitation link leads. Only the state is known when it belongs to another account. */
export type InvitationPreview =
  | { state: "other_account" }
  | (ReceivedInvitation & {
      state: "pending" | "expired" | "archived" | "accepted" | "declined" | "cancelled";
      space_id: string;
    });

export type SpaceActivity = {
  id: string;
  actor_id: string | null;
  type: string;
  /** What the actor did, to be read after their name. */
  description: string;
  /** Integer centavos in the space's currency. */
  amount: number | null;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  created_at: string;
};
