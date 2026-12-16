import { createContext } from "react";
import type { User } from "./api";

export interface AuthState {
  /** The logged-in user, or null. */
  user: User | null;
  /** True once the first GET /api/auth/me on load has answered. Until then `user` is not known yet. */
  checked: boolean;
  /** Reads the user again from GET /api/auth/me (after a login, for example). */
  refreshUser: () => Promise<User | null>;
  /** Forgets the user (after a password change ends every session). */
  clearUser: () => void;
}

/** Filled by AuthProvider (src/context/auth/AuthContext.tsx); read with useAuth(). */
export const AuthContext = createContext<AuthState | null>(null);
