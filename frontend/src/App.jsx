import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayoutShell } from "./components/AppLayout";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { ToastProvider } from "./context/ToastContext";
import { ProtectedRoute } from "./routes/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { CitizenDashboardPage } from "./pages/CitizenDashboardPage";
import { ReportIssuePage } from "./pages/ReportIssuePage";
import { MyComplaintsPage } from "./pages/MyComplaintsPage";
import { NearbyMapPage } from "./pages/NearbyMapPage";
import { ComplaintDetailPage } from "./pages/ComplaintDetailPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { AuthorityDashboardPage } from "./pages/AuthorityDashboardPage";
import { AuthorityComplaintsPage } from "./pages/AuthorityComplaintsPage";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AdminComplaintsPage } from "./pages/AdminComplaintsPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { AdminDepartmentsPage } from "./pages/AdminDepartmentsPage";
import { AdminCategoriesPage } from "./pages/AdminCategoriesPage";
import { AdminSLAPage } from "./pages/AdminSLAPage";
import { AdminAnalyticsPage } from "./pages/AdminAnalyticsPage";

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
            <Routes>
              {/* Public */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Persistent Authenticated Shell */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayoutShell />
                  </ProtectedRoute>
                }
              >
                {/* Shared Authenticated */}
                <Route path="/map" element={<NearbyMapPage />} />
                <Route path="/complaints/:id" element={<ComplaintDetailPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/profile" element={<ProfilePage />} />

                {/* Citizen */}
                <Route element={<ProtectedRoute allowedRoles={["CITIZEN"]} />}>
                  <Route path="/citizen/dashboard" element={<CitizenDashboardPage />} />
                  <Route path="/citizen/report" element={<ReportIssuePage />} />
                  <Route path="/citizen/complaints" element={<MyComplaintsPage />} />
                </Route>

                {/* Municipal Authority */}
                <Route element={<ProtectedRoute allowedRoles={["AUTHORITY", "ADMIN"]} />}>
                  <Route path="/authority/dashboard" element={<AuthorityDashboardPage />} />
                  <Route path="/authority/complaints" element={<AuthorityComplaintsPage />} />
                </Route>

                {/* Super Administrator */}
                <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
                  <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                  <Route path="/admin/complaints" element={<AdminComplaintsPage />} />
                  <Route path="/admin/users" element={<AdminUsersPage />} />
                  <Route path="/admin/departments" element={<AdminDepartmentsPage />} />
                  <Route path="/admin/categories" element={<AdminCategoriesPage />} />
                  <Route path="/admin/sla" element={<AdminSLAPage />} />
                  <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
