import { useCallback, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Tabs } from "@rnine/ninesync";
import { useAuth } from "../../context/auth/useAuth";
import { getFeed, type FeedSort } from "../../modules/posts/api";
import Composer from "./Composer";
import FeedList from "./FeedList";
import "./Feed.scss";

/**
 * The feed (/): the composer on top (logged-in, non-TEMP users), then
 * Trending (the default, /) and Fresh (?sort=newest) tabs. Logged-out visitors
 * see only public posts; logged-in users also see private ones. The lists
 * start again when someone logs in or out.
 */
const Feed = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sort: FeedSort = params.get("sort") === "newest" ? "newest" : "trending";
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Overridden during render once the shared user is known (after login, or from
  // GET /api/auth/me on load): https://react.dev/learn/you-might-not-need-an-effect
  if (isLoggedIn !== (user !== null)) {
    setIsLoggedIn(user !== null);
  }

  const canPost = user !== null && user.user_status !== "TEMP";
  const loadTrending = useCallback((offset: number, asOf?: string) => getFeed("trending", offset, asOf), []);
  const loadFresh = useCallback((offset: number, asOf?: string) => getFeed("newest", offset, asOf), []);

  return (
    <div className="ump-feed">
      <div>{isLoggedIn && user ? `Logged in as ${user.username}` : "Not logged in"}</div>
      {canPost && <Composer onPosted={(id) => navigate(`/posts/${id}`)} />}
      <Tabs
        label="Feed"
        value={sort}
        onChange={(id) => setParams(id === "newest" ? { sort: "newest" } : {})}
        items={[
          {
            id: "trending",
            label: "Trending",
            content: <FeedList key={`trending-${user?.id}`} load={loadTrending} emptyTitle="No posts yet" />,
          },
          {
            id: "newest",
            label: "Fresh",
            content: <FeedList key={`newest-${user?.id}`} load={loadFresh} emptyTitle="No posts yet" />,
          },
        ]}
      />
    </div>
  );
};

export default Feed;
