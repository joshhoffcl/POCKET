import { z } from "zod";
import { type Currency, currencies } from "../../lib/money.ts";
import { emailSchema } from "../auth/schemas.ts";
import { optionalText, pageNumber, recordId, requiredText } from "../../lib/validation.ts";

/** The same lists are check constraints in the database. */
export const spaceTypes = {
  family: "Family",
  couple: "Couple",
  friends: "Friends / Barkada",
  travel: "Travel",
  project: "Project",
  custom: "Custom",
} as const;
export type SpaceType = keyof typeof spaceTypes;

export const spaceRoles = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" } as const;
export type SpaceRole = keyof typeof spaceRoles;

/** Shown beside each role a person can be given. */
export const roleSummaries: Record<Exclude<SpaceRole, "owner">, string> = {
  admin: "Manages people, goals and budgets",
  member: "Adds contributions and expenses",
  viewer: "Sees everything, changes nothing",
};
const grantableRoles = z.enum(["admin", "member", "viewer"], "Choose a role.");

const typeNames = Object.keys(spaceTypes) as [SpaceType, ...SpaceType[]];

export const spaceSchema = z.object({
  id: recordId,
  name: requiredText(80, "Give the space a name."),
  type: z.enum(typeNames, "Choose a type."),
  description: optionalText(500),
});

export const newSpaceSchema = spaceSchema.extend({
  currency: z.enum(Object.keys(currencies) as [Currency, ...Currency[]], "Choose a currency."),
});

export const invitationSchema = emailSchema.extend({ spaceId: recordId, role: grantableRoles });
export const memberSchema = z.object({ spaceId: recordId, memberId: recordId });
export const memberRoleSchema = memberSchema.extend({ role: grantableRoles });
export const responseSchema = z.object({ id: recordId, answer: z.enum(["accept", "decline"]) });

export const spaceFilterSchema = z.object({
  status: z.enum(["active", "archived"]).catch("active"),
  q: z.string().trim().max(80).catch(""),
  type: z.enum(typeNames).or(z.literal("")).catch(""),
});
export type SpaceFilters = z.output<typeof spaceFilterSchema>;

export const activityFilterSchema = z.object({ page: pageNumber });
