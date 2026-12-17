import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeUser, renderApp } from "../../test/utils";
import Settings from "./Settings";

const renderSettings = (path: string, user = makeUser()) => renderApp(<Settings />, { path, route: "/settings/*", user });

describe("Settings tabs", () => {
  it("opens /settings on Profile for a normal account", () => {
    renderSettings("/settings");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/profile");
  });

  it("keeps TEMP accounts on Password, with the other tabs disabled", () => {
    renderSettings("/settings/profile", makeUser({ user_status: "TEMP" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/password");
  });

  it("shows TEMP accounts' other tabs as disabled", () => {
    renderSettings("/settings/password", makeUser({ user_status: "TEMP" }));
    expect(screen.getByRole("tab", { name: "Profile" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: "Password" })).toBeEnabled();
  });

  it("hides the Dashboard from users and sends them away from it", () => {
    renderSettings("/settings/dashboard");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/profile");
    expect(screen.queryByRole("tab", { name: "Dashboard" })).not.toBeInTheDocument();
  });

  it("shows the Dashboard to moderators", () => {
    renderSettings("/settings/privacy", makeUser({ role: "MODERATOR" }));
    expect(screen.getByRole("tab", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Privacy" })).toHaveAttribute("aria-selected", "true");
  });
});
