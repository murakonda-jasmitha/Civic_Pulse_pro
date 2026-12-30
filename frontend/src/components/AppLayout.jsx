import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ArrowDownToLine,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Clock,
  FilePlus2,
  FolderKanban,
  HandCoins,
  HardHat,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { notificationsApi } from "../services/civicService";

function getNavItems(role) {
  if (role === "ADMIN") {
    return [
      { to: "/admin/dashboard", label: "Admin Overview", icon: LayoutDashboard },
      { to: "/admin/finance", label: "Finance & Funds", icon: Landmark },
      { to: "/admin/workers", label: "Workers Registry", icon: HardHat },
      { to: "/admin/wallet-credits", label: "Add Money to Wallet", icon: Wallet },
      { to: "/admin/donations", label: "Donations Registry", icon: HeartHandshake },
      { to: "/admin/distributions", label: "Distributions & SLA", icon: HandCoins },
      { to: "/admin/withdrawals", label: "Payout Withdrawals", icon: ArrowDownToLine },
      { to: "/admin/analytics", label: "City Analytics", icon: BarChart3 },
      { to: "/admin/complaints", label: "All Complaints", icon: ClipboardList },
      { to: "/admin/users", label: "Users & Authorities", icon: Users },
      { to: "/admin/departments", label: "Departments", icon: Building2 },
      { to: "/admin/categories", label: "Issue Categories", icon: FolderKanban },
      { to: "/admin/sla", label: "SLA Policies", icon: Clock },
      { to: "/admin/system-settings", label: "System Settings", icon: Settings },
      { to: "/donate", label: "Donate to Dept", icon: HeartHandshake },
      { to: "/map", label: "Civic Hotspot Map", icon: MapPin },
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/profile", label: "My Profile", icon: UserCircle },
    ];
  }
  if (role === "AUTHORITY") {
    return [
      { to: "/authority/dashboard", label: "Authority Dashboard", icon: LayoutDashboard },
      { to: "/authority/complaints", label: "Department Queue", icon: ClipboardList },
      { to: "/admin/workers", label: "Dept Workers", icon: HardHat },
      { to: "/donate", label: "Donate to Dept", icon: HeartHandshake },
      { to: "/map", label: "Civic Hotspot Map", icon: MapPin },
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/profile", label: "My Profile", icon: UserCircle },
    ];
  }
  if (role === "WORKER") {
    return [
      { to: "/worker/dashboard", label: "Worker Dashboard", icon: LayoutDashboard },
      { to: "/worker/wallet", label: "Wallet & Ledger", icon: Wallet },
      { to: "/worker/withdraw", label: "Withdraw Funds", icon: ArrowDownToLine },
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/profile", label: "My Profile", icon: UserCircle },
    ];
  }
  return [
    { to: "/citizen/dashboard", label: "Citizen Dashboard", icon: LayoutDashboard },
    { to: "/citizen/report", label: "Report Civic Issue", icon: FilePlus2 },
    { to: "/citizen/complaints", label: "My Complaints", icon: ClipboardList },
    { to: "/donate", label: "Donate to Dept", icon: HeartHandshake },
    { to: "/map", label: "Nearby Issues Map", icon: MapPin },
    { to: "/notifications", label: "Notifications", icon: Bell },
    { to: "/profile", label: "My Profile", icon: UserCircle },
  ];
}

export function AppLayout({ children, title, subtitle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    notificationsApi
      .list({ is_read: "false", page_size: 1 })
      .then((res) => {
        if (active) setUnreadCount(res.unread_count || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const navItems = getNavItems(user?.role);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex h-16 items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Toggle navigation"
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-navy text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <span className="text-base font-bold tracking-tight text-civic-navy">
                  CivicPulse 2.0
                </span>
                <p className="hidden text-[11px] text-slate-500 sm:block">
                  Impact-Aware Civic Intelligence
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-900">
                  {user?.full_name || user?.username}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-civic-blue">
                  {user?.role}
                  {user?.department_name ? ` · ${user.department_name}` : ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 top-16 z-20 w-64 transform border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <nav className="flex h-full flex-col justify-between p-4">
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-civic-navy text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
              <p className="font-semibold text-slate-800">Accountability SLA</p>
              <p className="mt-0.5">
                Critical: 24h · High: 48h · Medium: 5d · Low: 7d
              </p>
            </div>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-4 lg:p-8">
          {(title || subtitle) && (
            <div className="mb-6">
              {title && (
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
              )}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
