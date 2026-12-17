import { ROLE_ORDER, type Role, type User } from "../../modules/auth/api";

/**
 * What a user may open in Settings. The API checks every request by the roles
 * table's levels; these only decide what the UI shows, using ROLE_ORDER.
 */
const rank = (role: Role) => ROLE_ORDER.indexOf(role);

/** TEMP accounts can only change their password. */
export const isTemp = (user: User) => user.user_status === "TEMP";

/** The Dashboard tab: Moderator and up (hidden for USER). */
export const canSeeDashboard = (user: User) => rank(user.role) >= rank("MODERATOR");

/** Users in the Dashboard: Admin and Root (hidden from Moderators). */
export const canManageUsers = (user: User) => rank(user.role) >= rank("ADMIN");

/** Roles the user can give: those below their own, never ROOT. */
export const assignableRoles = (user: User) =>
  ROLE_ORDER.filter((role) => role !== "ROOT" && rank(role) < rank(user.role));

/** Whether the user can change this user's role: someone else, below them, and not ROOT. */
export const canChangeRoleOf = (user: User, target: { id: number; role: Role }) =>
  target.id !== user.id && target.role !== "ROOT" && rank(target.role) < rank(user.role);

/** Where /settings opens: the first tab the user can use. */
export const firstSettingsPath = (user: User) =>
  isTemp(user) ? "/settings/password" : "/settings/profile";
