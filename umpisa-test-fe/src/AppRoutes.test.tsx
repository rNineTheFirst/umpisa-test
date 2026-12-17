import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "./modules/auth/helpers";
import type { User } from "./modules/auth/api";
import { api } from "./modules/common/helpers";
import { LocationProbe, makeUser } from "./test/utils";
import AppRoutes from "./AppRoutes";

function renderRoutes(path: string, user: User | null = null) {
  const auth = { user, checked: true, refreshUser: vi.fn(async () => user), clearUser: vi.fn() };
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const location = () => screen.getByTestId("location");

describe("AppRoutes unknown addresses", () => {
  beforeEach(() => {
    // No network: every request fails, pages show their error states.
    for (const method of ["get", "post", "put", "patch", "delete"] as const) {
      vi.spyOn(api, method).mockRejectedValue(new Error("offline"));
    }
  });

  it("shows Page not found inside the main layout", () => {
    renderRoutes("/xyz");
    expect(screen.getByText("Page not found")).toBeInTheDocument();
    expect(screen.getAllByText("Feed").length).toBeGreaterThan(0);
    expect(location()).toHaveTextContent("/xyz");
  });

  it("sends an unknown settings tab to Profile", async () => {
    renderRoutes("/settings/nonsense", makeUser());
    await waitFor(() => expect(location()).toHaveTextContent("/settings/profile"));
  });

  it("sends an unknown dashboard item to Users for an admin", async () => {
    renderRoutes("/settings/dashboard/nope", makeUser({ role: "ADMIN" }));
    await waitFor(() => expect(location()).toHaveTextContent("/settings/dashboard/users"));
  });

  it("sends an unknown dashboard item to Audit logs for a moderator", async () => {
    renderRoutes("/settings/dashboard/nope", makeUser({ role: "MODERATOR" }));
    await waitFor(() => expect(location()).toHaveTextContent("/settings/dashboard/audit-logs"));
  });

  it("sends logged-out visitors from /settings/nonsense to the feed", async () => {
    renderRoutes("/settings/nonsense");
    await waitFor(() => expect(location()).toHaveTextContent(/^\/$/));
  });
});
