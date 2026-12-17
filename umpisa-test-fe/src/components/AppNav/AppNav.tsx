import { useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { Alert, Button, Divider, MenuRail, Modal, Progress, Skeleton, Stack, Text, Wordmark } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";
import { logout } from "../../modules/auth/api";
import { getErrorMessage } from "../../modules/common/helpers";
import TempBanner from "../TempBanner/TempBanner";
import "./AppNav.scss";

/** Where each nav item goes. Profile goes to the logged-in user's own /profile/:username. */
const PATHS: Record<string, string> = {
  feed: "/",
  settings: "/settings",
  login: "/login",
};

/**
 * The app's layout for the main pages, after rnine.dev: the wordmark fixed in
 * the top-left corner, and a centred group of a fixed menu and the page.
 * Logged in: Feed, Profile, Settings, a divider, Log out (asks first, in a Modal).
 * Logged out: Feed, a divider, Log in. Profile and Settings, with the divider
 * above them, slide up under Feed on log out and back down on log in.
 * Below 900px (ninesync's md breakpoint) the menu sits above the page.
 * Profile is active on any /profile/:username page, not only the user's own;
 * Settings on /settings and every tab under it.
 */
const AppNav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, checked, clearUser } = useAuth();
  const [error, setError] = useState<string>();
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);

  const feedItems = [{ key: "feed", label: "Feed" }];
  // Always rendered, so they can slide up under Feed on log out and back down on log in.
  const userItems = [
    { key: "profile", label: "Profile" },
    { key: "settings", label: "Settings" },
  ];
  const endItems = user ? [{ key: "logout", label: "Log out" }] : [{ key: "login", label: "Log in" }];
  const activeKey = pathname.startsWith("/profile/")
    ? "profile"
    : pathname.startsWith("/settings")
      ? "settings"
      : (Object.keys(PATHS).find((key) => PATHS[key] === pathname) ?? null);

  const handleSelect = (key: string) => {
    if (key === "profile") {
      if (user) navigate(`/profile/${encodeURIComponent(user.username)}`);
      return;
    }
    if (key !== "logout") {
      navigate(PATHS[key]);
      return;
    }
    if (!loggingOut) setConfirmingLogout(true);
  };

  /** After "Log out" in the dialog: it closes at once, and the menu's Progress shows while the request runs. */
  const handleLogout = async () => {
    setConfirmingLogout(false);
    if (loggingOut) return;
    setError(undefined);
    setLoggingOut(true);
    try {
      await logout();
      clearUser();
      navigate("/");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <div className="ump-brand">
        <Wordmark>GeneSees</Wordmark>
      </div>
      <div className="ump-shell">
        <div className="ump-shell__nav">
          <Stack className="ump-shell__menu">
            {checked ? (
              <>
                {/* Feed and the sliding part share one Stack child, so the hidden part adds no gap. */}
                <div>
                  <MenuRail items={feedItems} activeKey={activeKey} onSelect={handleSelect} label="Main" />
                  <div
                    className={`ump-nav-user${user ? " ump-nav-user--open" : ""}`}
                    aria-hidden={!user}
                    inert={!user}
                  >
                    <div className="ump-nav-user__inner">
                      <Stack className="ump-nav-user__content">
                        <Divider />
                        <MenuRail items={userItems} activeKey={activeKey} onSelect={handleSelect} label="Your pages" />
                      </Stack>
                    </div>
                  </div>
                </div>
                <Divider />
                <MenuRail items={endItems} activeKey={activeKey} onSelect={handleSelect} label="Account" />
                {loggingOut && <Progress label="Logging out" />}
              </>
            ) : (
              // Not known yet whether someone is logged in: don't show the logged-out menu first.
              <div aria-busy="true">
                <Skeleton />
              </div>
            )}
          </Stack>
        </div>
        <main className="ump-shell__page">
          {checked ? (
            <>
              <TempBanner />
              {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
              <Outlet />
            </>
          ) : (
            <div aria-busy="true">
              <Skeleton />
            </div>
          )}
        </main>
      </div>
      <Modal
        isOpen={confirmingLogout}
        onClose={() => setConfirmingLogout(false)}
        title="Log out?"
        showCloseButton
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmingLogout(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleLogout()}>
              Log out
            </Button>
          </>
        }
      >
        <Text>Are you sure you want to log out?</Text>
      </Modal>
    </>
  );
};

export default AppNav;
