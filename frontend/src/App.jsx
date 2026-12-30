import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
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
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { AdminDepartmentsPage } from "./pages/AdminDepartmentsPage";
import { AdminCategoriesPage } from "./pages/AdminCategoriesPage";
import { AdminSLAPage } from "./pages/AdminSLAPage";
import { AdminAnalyticsPage } from "./pages/AdminAnalyticsPage";
import { AdminWorkersPage } from "./pages/AdminWorkersPage";
import { AdminFinanceDashboardPage } from "./pages/AdminFinanceDashboardPage";
import { AdminDistributionsPage } from "./pages/AdminDistributionsPage";
import { AdminWithdrawalsPage } from "./pages/AdminWithdrawalsPage";
import { AdminWalletCreditsPage } from "./pages/AdminWalletCreditsPage";
import { AdminDonationsPage } from "./pages/AdminDonationsPage";
import { AdminSystemConfigPage } from "./pages/AdminSystemConfigPage";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { DonatePage } from "./pages/DonatePage";
import { WorkerLoginPage } from "./pages/WorkerLoginPage";
import { WorkerDashboardPage } from "./pages/WorkerDashboardPage";
import { WorkerProfilePage } from "./pages/WorkerProfilePage";
import { WorkerDepartmentPage } from "./pages/WorkerDepartmentPage";
import { WorkerWalletPage } from "./pages/WorkerWalletPage";
import { WorkerTransactionsPage } from "./pages/WorkerTransactionsPage";
import { WorkerWithdrawPage } from "./pages/WorkerWithdrawPage";
import { WorkerWithdrawalHistoryPage } from "./pages/WorkerWithdrawalHistoryPage";
import { WorkerNotificationsPage } from "./pages/WorkerNotificationsPage";
import { WorkerChangePasswordPage } from "./pages/WorkerChangePasswordPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/worker/login" element={<WorkerLoginPage />} />
          <Route path="/forgot-password" element={<ResetPasswordPage />} />
          <Route path="/worker/setup-password" element={<ResetPasswordPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Shared Authenticated */}
          <Route
            path="/map"
            element={
              <ProtectedRoute>
                <NearbyMapPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/complaints/:id"
            element={
              <ProtectedRoute>
                <ComplaintDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          {/* Citizen */}
          <Route
            path="/citizen/dashboard"
            element={
              <ProtectedRoute allowedRoles={["CITIZEN"]}>
                <CitizenDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/citizen/report"
            element={
              <ProtectedRoute allowedRoles={["CITIZEN"]}>
                <ReportIssuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/citizen/complaints"
            element={
              <ProtectedRoute allowedRoles={["CITIZEN"]}>
                <MyComplaintsPage />
              </ProtectedRoute>
            }
          />

          {/* Municipal Authority */}
          <Route
            path="/authority/dashboard"
            element={
              <ProtectedRoute allowedRoles={["AUTHORITY", "ADMIN"]}>
                <AuthorityDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/authority/complaints"
            element={
              <ProtectedRoute allowedRoles={["AUTHORITY", "ADMIN"]}>
                <AuthorityComplaintsPage />
              </ProtectedRoute>
            }
          />

          {/* Super Administrator */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/finance"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminFinanceDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/workers"
            element={
              <ProtectedRoute allowedRoles={["AUTHORITY", "ADMIN"]}>
                <AdminWorkersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/distributions"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminDistributionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/withdrawals"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminWithdrawalsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/wallet-credits"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminWalletCreditsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/donations"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminDonationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/system-settings"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminSystemConfigPage />
              </ProtectedRoute>
            }
          />

          {/* Department Donation Portal */}
          <Route
            path="/donate"
            element={
              <ProtectedRoute>
                <DonatePage />
              </ProtectedRoute>
            }
          />

          {/* Worker Portal */}
          <Route
            path="/worker/dashboard"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/profile"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/department"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerDepartmentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/wallet"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerWalletPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/transactions"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerTransactionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/withdraw"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerWithdrawPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/withdrawal-history"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerWithdrawalHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/notifications"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerNotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/change-password"
            element={
              <ProtectedRoute allowedRoles={["WORKER"]}>
                <WorkerChangePasswordPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/complaints"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AuthorityComplaintsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/departments"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminDepartmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/categories"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminCategoriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/sla"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminSLAPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminAnalyticsPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
