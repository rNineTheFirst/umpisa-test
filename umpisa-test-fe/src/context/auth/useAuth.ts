import { useContext } from "react";
import { AuthContext } from "../../modules/auth/helpers";

/** The shared auth state. Must be used inside AuthProvider. */
export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
