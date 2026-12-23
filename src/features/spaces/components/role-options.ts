import { roleSummaries, type SpaceRole, spaceRoles } from "../schemas";

/** The roles someone may hand out. Only the owner makes admins. */
export function roleOptions(myRole: SpaceRole) {
  const roles = myRole === "owner" ? (["admin", "member", "viewer"] as const) : (["member", "viewer"] as const);
  return roles.map((role) => ({ value: role, label: `${spaceRoles[role]}: ${roleSummaries[role].toLowerCase()}` }));
}
