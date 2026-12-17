import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@rnine/ninesync";
import { BrowserRouter, Route, Routes } from "react-router";

import "./main.scss";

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
import ThemeToggle from "./components/ThemeToggle/ThemeToggle";
import { AuthProvider } from "./context/auth/AuthContext";
import AppNav from "./components/AppNav/AppNav";
import RequireAuth from "./components/RequireAuth/RequireAuth";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ThemeToggle />
        <AuthProvider>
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
                  </Route>
                </Route>
              </Route>
            </Route>
            <Route path="/login" element={<Login />} />
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
