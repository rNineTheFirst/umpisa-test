// Test helpers: a user, and rendering inside the router and the auth context.
import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { vi } from "vitest";
import { AuthContext, type AuthState } from "../modules/auth/helpers";
import type { User } from "../modules/auth/api";

/** A logged-in user as GET /api/auth/me returns it. */
export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    username: "ann",
    role: "USER",
    user_status: "NORMAL",
    f_name: "Ann",
    m_name: null,
    l_name: "Lee",
    name_format: "DEFAULT",
    bio: null,
    is_private: false,
    has_avatar: false,
    has_cover: false,
    ...overrides,
  };
}

/** Shows the current address, so tests can check redirects. */
export function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

/**
 * Renders `ui` at `path` (matched by `route`, default the same) inside the auth
 * context, with a LocationProbe on every address.
 */
export function renderApp(
  ui: ReactElement,
  { path = "/", route, user = null, checked = true }: { path?: string; route?: string; user?: User | null; checked?: boolean } = {},
) {
  const auth: AuthState = {
    user,
    checked,
    refreshUser: vi.fn(async () => user),
    clearUser: vi.fn(),
  };
  const result = render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route ?? path.split("?")[0]} element={ui} />
          <Route path="*" element={null} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return { ...result, auth };
}
