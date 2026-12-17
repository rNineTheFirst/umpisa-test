import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@rnine/ninesync";
import { BrowserRouter, Route, Routes } from "react-router";

import "./main.scss";

import { Login, ChangePassword } from "./pages/Login";
import Feed from "./pages/Feed/Feed";
import Profile from "./pages/Profile/Profile";
import Settings from "./pages/Settings/Settings";
import { AuthProvider } from "./context/auth/AuthContext";
import AppNav from "./components/AppNav/AppNav";
import RequireAuth from "./components/RequireAuth/RequireAuth";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            <Route element={<AppNav />}>
              <Route path="/" element={<Feed />} />
              {/* Open to logged-out visitors too: the API decides from the profile's visibility. */}
              <Route path="/profile/:username" element={<Profile />} />
              <Route element={<RequireAuth />}>
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Route>
            <Route path="/login" element={<Login />} />
            <Route path="/change-password" element={<ChangePassword />} />
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
