import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@rnine/ninesync";
import { BrowserRouter } from "react-router";

import "./main.scss";

import ThemeToggle from "./components/ThemeToggle/ThemeToggle";
import { AuthProvider } from "./context/auth/AuthContext";
import AppRoutes from "./AppRoutes";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ThemeToggle />
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
