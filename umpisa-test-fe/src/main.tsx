import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@rnine/ninesync";
import { BrowserRouter, Route, Routes } from "react-router";

import "./main.scss";

import { Login, ChangePassword } from "./pages/Login";
import Feed from "./pages/Feed/Feed";
import { AuthProvider } from "./context/auth/AuthContext";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Feed />} />
            <Route path="/login" element={<Login />} />
            <Route path="/change-password" element={<ChangePassword />} />
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
