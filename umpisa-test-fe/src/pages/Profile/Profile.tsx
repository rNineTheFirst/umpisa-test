import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Alert, Avatar, Button, EmptyState, Skeleton, Tabs, Text } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";
import { getErrorMessage } from "../../modules/common/helpers";
import { getProfile, mediaUrl, type Profile as ProfileData, type ProfileResult } from "../../modules/users/api";
import RoleBadge from "../../components/RoleBadge/RoleBadge";
import { useCollapseOnScroll } from "./useCollapseOnScroll";
import "./Profile.scss";

/** What each tab shows until posts, comments and reactions exist. */
const EMPTY_TAB = <EmptyState title="Nope, nothing is here... yet." />;

const TABS = [
  { id: "posts", label: "Posts", content: EMPTY_TAB },
  { id: "comments", label: "Comments", content: EMPTY_TAB },
  { id: "reactions", label: "Reactions", content: EMPTY_TAB },
];

/** The result of one load, with which load it was (username and who's logged in). */
type Loaded = { key: string; result: ProfileResult } | { key: string; error: string };

/**
 * /profile/:username. Open to logged-out visitors: the API answers 401 for a
 * private profile when no one is logged in, and 404 for an unknown or
 * deleted user. Loads again when the username or the logged-in user changes.
 */
const Profile = () => {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const key = `${username}|${user?.id ?? ""}`;
  const [loaded, setLoaded] = useState<Loaded>();

  useEffect(() => {
    let current = true;
    getProfile(username)
      .then((result) => current && setLoaded({ key, result }))
      .catch((error) => current && setLoaded({ key, error: getErrorMessage(error) }));
    return () => {
      current = false;
    };
  }, [username, key]);

  // Still loading this profile (or the previous one is on screen).
  if (!loaded || loaded.key !== key) {
    return (
      <div aria-busy="true">
        <Skeleton />
      </div>
    );
  }
  if ("error" in loaded) return <Alert tone="danger" title={loaded.error} />;
  if (loaded.result.status === "private") {
    return (
      <EmptyState
        title="This profile is private"
        description="Log in to see it"
        action={<Button onClick={() => navigate("/login")}>Log in</Button>}
      />
    );
  }
  if (loaded.result.status === "not-found") return <EmptyState title="Profile not found" />;

  return (
    <>
      <ProfileBanner profile={loaded.result.profile} />
      <Tabs items={TABS} label="Profile activity" />
    </>
  );
};

/**
 * The cover, avatar, name, username, role and bio. Sticks to the top of the
 * window and collapses with the scroll down to the avatar and name.
 */
const ProfileBanner = ({ profile }: { profile: ProfileData }) => {
  const bannerRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  useCollapseOnScroll(bannerRef, sentinelRef, profile);

  return (
    <>
      <div ref={sentinelRef} aria-hidden="true" />
      <header ref={bannerRef} className="ump-profile-banner">
        <div className="ump-profile-banner__collapse ump-profile-banner__cover" data-collapse>
          <div className="ump-profile-banner__cover-box">
            {profile.hasCover && <img src={mediaUrl(profile.username, "cover")} alt="" />}
          </div>
        </div>
        <div className="ump-profile-banner__body">
          <div className="ump-profile-banner__main">
            <Avatar
              className="ump-profile-banner__avatar"
              name={profile.displayName}
              src={profile.hasAvatar ? mediaUrl(profile.username, "avatar") : undefined}
              size="lg"
            />
            <div className="ump-profile-banner__ident">
              <Text variant="h2" as="h1">
                {profile.displayName}
              </Text>
              <div className="ump-profile-banner__collapse" data-collapse>
                <div className="ump-profile-banner__meta">
                  <Text variant="body-sm" tone="muted">
                    @{profile.username}
                  </Text>
                  <RoleBadge role={profile.role} />
                </div>
              </div>
            </div>
          </div>
          {profile.bio && (
            <div className="ump-profile-banner__collapse" data-collapse>
              <div className="ump-profile-banner__bio">
                <Text measure>{profile.bio}</Text>
              </div>
            </div>
          )}
        </div>
      </header>
    </>
  );
};

export default Profile;
