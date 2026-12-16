// import React from 'react'

import { useState } from "react";
import { useAuth } from "../../context/auth/useAuth";

const Feed = () => {
  const { user } = useAuth();
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Overridden during render once the shared user is known (after login, or from
  // GET /api/auth/me on load): https://react.dev/learn/you-might-not-need-an-effect
  if (isLoggedIn !== (user !== null)) {
    setIsLoggedIn(user !== null);
  }

  return (
    <div>
      <div>Feed</div>
      <div>{isLoggedIn && user ? `Logged in as ${user.username}` : "Not logged in"}</div>
    </div>
  );
};

export default Feed;
