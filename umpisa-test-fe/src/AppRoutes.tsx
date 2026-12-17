import { Route, Routes } from "react-router";

import { Login } from "./pages/Login";
import Feed from "./pages/Feed/Feed";
import Profile from "./pages/Profile/Profile";
import Post from "./pages/Post/Post";
import EditPost from "./pages/Post/EditPost";
import Settings from "./pages/Settings/Settings";
import ProfileSettings from "./pages/Settings/Profile/ProfileSettings";
import PrivacySettings from "./pages/Settings/Privacy/PrivacySettings";
import PasswordSettings from "./pages/Settings/Password/PasswordSettings";
import Dashboard from "./pages/Settings/Dashboard/Dashboard";
import UsersAdmin from "./pages/Settings/Dashboard/Users/UsersAdmin";
import AuditLogs from "./pages/Settings/Dashboard/AuditLogs/AuditLogs";
import NotFound from "./pages/NotFound/NotFound";
import AppNav from "./components/AppNav/AppNav";
import RequireAuth from "./components/RequireAuth/RequireAuth";

/** The app's route tree (rendered by main.tsx inside the router and providers). */
const AppRoutes = () => (
  <Routes>
    <Route element={<AppNav />}>
      <Route path="/" element={<Feed />} />
      {/* Open to logged-out visitors too: the API decides from the profile's visibility. */}
      <Route path="/profile/:username" element={<Profile />} />
      {/* Open to logged-out visitors too: private authors' posts need a login (the API decides). */}
      <Route path="/posts/:id" element={<Post />} />
      <Route element={<RequireAuth />}>
        <Route path="/posts/:id/edit" element={<EditPost />} />
        {/* Each tab is a sub-path; Settings sends /settings and locked tabs to the first one the user can open. */}
        <Route path="/settings" element={<Settings />}>
          <Route path="profile" element={<ProfileSettings />} />
          <Route path="privacy" element={<PrivacySettings />} />
          <Route path="password" element={<PasswordSettings />} />
          <Route path="dashboard" element={<Dashboard />}>
            <Route path="users" element={<UsersAdmin />} />
            <Route path="audit-logs" element={<AuditLogs />} />
            {/* Unknown dashboard item: Dashboard redirects to the first allowed one. */}
            <Route path="*" element={null} />
          </Route>
          {/* Unknown tab: Settings redirects to the first tab the user can open. */}
          <Route path="*" element={null} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Route>
    <Route path="/login" element={<Login />} />
  </Routes>
);

export default AppRoutes;
