import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import LandingPage from "@/pages/LandingPage";
import AdminLoginPage from "@/pages/admin/AdminLoginPage";
import AdminLayout from "@/components/layout/AdminLayout";
import DashboardPage from "@/pages/admin/DashboardPage";
import GearsPage from "@/pages/admin/GearsPage";
import CategoriesPage from "@/pages/admin/CategoriesPage";
import GearGroupsPage from "@/pages/admin/GearGroupsPage";
import BookingsPage from "@/pages/admin/BookingsPage";
import BookingCalendarPage from "@/pages/admin/BookingCalendarPage";
import ReportsPage from "@/pages/admin/ReportsPage";
import SettingsPage from "@/pages/admin/SettingsPage";

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="gears" element={<GearsPage />} />
            <Route path="groups" element={<GearGroupsPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="calendar" element={<BookingCalendarPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
