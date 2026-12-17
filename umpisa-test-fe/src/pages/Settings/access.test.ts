import { describe, expect, it } from "vitest";
import { makeUser } from "../../test/utils";
import { assignableRoles, canChangeRoleOf, canManageUsers, canSeeDashboard, firstSettingsPath } from "./access";

describe("Settings access", () => {
  it("shows the Dashboard from Moderator up, and Users from Admin up", () => {
    expect(canSeeDashboard(makeUser({ role: "USER" }))).toBe(false);
    expect(canSeeDashboard(makeUser({ role: "MODERATOR" }))).toBe(true);
    expect(canManageUsers(makeUser({ role: "MODERATOR" }))).toBe(false);
    expect(canManageUsers(makeUser({ role: "ADMIN" }))).toBe(true);
  });

  it("offers only roles below your own, never ROOT", () => {
    expect(assignableRoles(makeUser({ role: "ADMIN" }))).toEqual(["USER", "MODERATOR"]);
    expect(assignableRoles(makeUser({ role: "ROOT" }))).toEqual(["USER", "MODERATOR", "ADMIN"]);
    expect(assignableRoles(makeUser({ role: "USER" }))).toEqual([]);
  });

  it("lets you change someone else's role only when they're below you and not ROOT", () => {
    const admin = makeUser({ id: 1, role: "ADMIN" });
    expect(canChangeRoleOf(admin, { id: 2, role: "MODERATOR" })).toBe(true);
    expect(canChangeRoleOf(admin, { id: 2, role: "ADMIN" })).toBe(false);
    expect(canChangeRoleOf(admin, { id: 1, role: "USER" })).toBe(false);
    expect(canChangeRoleOf(makeUser({ role: "ROOT" }), { id: 2, role: "ROOT" })).toBe(false);
  });

  it("opens TEMP accounts on Password and everyone else on Profile", () => {
    expect(firstSettingsPath(makeUser({ user_status: "TEMP" }))).toBe("/settings/password");
    expect(firstSettingsPath(makeUser())).toBe("/settings/profile");
  });
});
