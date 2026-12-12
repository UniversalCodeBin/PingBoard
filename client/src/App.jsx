import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Loading } from "./components/Feedback.jsx";
import Layout from "./components/Layout.jsx";
import { useAuth } from "./hooks/useAuth.jsx";
import Activity from "./pages/Activity.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Incidents from "./pages/Incidents.jsx";
import MonitorForm from "./pages/MonitorForm.jsx";
import Monitors from "./pages/Monitors.jsx";
import NotFound from "./pages/NotFound.jsx";
import ProjectDetail from "./pages/ProjectDetail.jsx";
import Projects from "./pages/Projects.jsx";
import PublicStatus from "./pages/PublicStatus.jsx";
import StatusPageSettings from "./pages/StatusPageSettings.jsx";

const MonitorDetail = lazy(() => import("./pages/MonitorDetail.jsx"));

function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading label="Signing you in" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function GuestOnly({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <Loading label="Signing you in" />;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
        <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
        <Route path="/status/:slug" element={<PublicStatus />} />
        <Route element={<RequireAuth><Layout /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="monitors" element={<Monitors />} />
          <Route path="monitors/new" element={<MonitorForm />} />
          <Route path="monitors/:id" element={<Suspense fallback={<Loading label="Loading monitor" />}><MonitorDetail /></Suspense>} />
          <Route path="monitors/:id/edit" element={<MonitorForm />} />
          <Route path="incidents" element={<Incidents />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:id" element={<ProjectDetail />} />
          <Route path="activity" element={<Activity />} />
          <Route path="status-page" element={<StatusPageSettings />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
