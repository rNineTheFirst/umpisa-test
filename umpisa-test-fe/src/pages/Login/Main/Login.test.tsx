import { useState, type ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as authApi from "../../../modules/auth/api";
import type { User } from "../../../modules/auth/api";
import { AuthContext } from "../../../modules/auth/helpers";
import { LocationProbe, makeUser } from "../../../test/utils";
import Login from "./Login";

/** Like the real AuthProvider: holds the user in state, so refreshUser updates the context. */
function StatefulAuth({
  initial,
  next,
  children,
}: {
  initial: User | null;
  next: User | null;
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(initial);
  const refreshUser = async () => {
    setUser(next);
    return next;
  };
  return (
    <AuthContext.Provider value={{ user, checked: true, refreshUser, clearUser: () => setUser(null) }}>
      {children}
    </AuthContext.Provider>
  );
}

function renderLogin(initial: User | null, next: User | null = null) {
  return render(
    <StatefulAuth initial={initial} next={next}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={null} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </StatefulAuth>,
  );
}

async function submitLogin() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/^Username/), "ann");
  await user.type(screen.getByLabelText(/^Password/), "abc");
  await user.click(screen.getByRole("button", { name: "Submit" }));
}

describe("Login redirect", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends a TEMP user to /settings/password after a successful login", async () => {
    vi.spyOn(authApi, "login").mockResolvedValue(undefined as never);
    renderLogin(null, makeUser({ user_status: "TEMP" }));
    await submitLogin();
    expect(await screen.findByTestId("location")).toHaveTextContent("/settings/password");
  });

  it("sends a NORMAL user to / after a successful login", async () => {
    vi.spyOn(authApi, "login").mockResolvedValue(undefined as never);
    renderLogin(null, makeUser());
    await submitLogin();
    expect(await screen.findByTestId("location")).toHaveTextContent(/^\/$/);
  });

  it("stays on /login when the login fails", async () => {
    vi.spyOn(authApi, "login").mockRejectedValue(new Error("nope"));
    renderLogin(null, makeUser());
    await submitLogin();
    expect(await screen.findByText("nope")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
  });

  it("sends an already logged-in TEMP user away from /login to /settings/password", () => {
    renderLogin(makeUser({ user_status: "TEMP" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/password");
  });

  it("sends an already logged-in NORMAL user away from /login to /", () => {
    renderLogin(makeUser());
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
  });
});
