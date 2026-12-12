import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { AuthProvider } from "./hooks/useAuth.jsx";
import "./index.css";

// Apply a saved theme before the first paint so signed-out pages match too.
try {
  const saved = localStorage.getItem("pingboard.theme");
  if (saved) document.documentElement.dataset.theme = saved;
} catch {
  // Storage unavailable: follow the system theme.
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
