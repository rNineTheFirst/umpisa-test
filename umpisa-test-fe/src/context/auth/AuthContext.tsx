import { useEffect, useState, type ReactNode } from "react";
import { getMe, type User } from "../../modules/auth/api";
import { AuthContext } from "../../modules/auth/helpers";

/** Holds the logged-in user for the whole app, read from GET /api/auth/me on load. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(false);

  const refreshUser = async () => {
    const me = await getMe();
    setUser(me);
    return me;
  };

  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecked(true));
  }, []);

  return (
    <AuthContext.Provider value={{ user, checked, refreshUser, clearUser: () => setUser(null) }}>
      {children}
    </AuthContext.Provider>
  );
}
