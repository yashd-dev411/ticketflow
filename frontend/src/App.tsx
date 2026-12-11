import { useEffect } from "react";
import type { ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Layout } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { MyBookingsPage } from "./pages/MyBookingsPage";
import { AdminPage } from "./pages/AdminPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { Spinner } from "./components/ui";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

function Protected({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <Spinner label="Checking your session" />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (admin && user.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}

function LoginRoute({ mode }: { mode: "login" | "register" }) {
  const { user, status } = useAuth();
  if (status === "loading") {
    return (
      <div className="grid min-h-full place-items-center">
        <Spinner label="Loading" />
      </div>
    );
  }
  if (user) return <Navigate to="/" replace />;
  return <AuthPage mode={mode} />;
}

function Shell() {
  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/login" element={<LoginRoute mode="login" />} />
          <Route path="/register" element={<LoginRoute mode="register" />} />
          <Route element={<Shell />}>
            <Route
              index
              element={
                <Protected>
                  <EventsPage />
                </Protected>
              }
            />
            <Route
              path="events/:id"
              element={
                <Protected>
                  <EventDetailPage />
                </Protected>
              }
            />
            <Route
              path="bookings"
              element={
                <Protected>
                  <MyBookingsPage />
                </Protected>
              }
            />
            <Route
              path="admin"
              element={
                <Protected admin>
                  <AdminPage />
                </Protected>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
