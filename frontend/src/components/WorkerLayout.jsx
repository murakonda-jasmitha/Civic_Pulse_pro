import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ArrowDownToLine,
  Bell,
  Building2,
  HardHat,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  UserCircle,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { notificationsApi } from "../services/civicService";

const WORKER_NAV = [
  { to: "/worker/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/worker/profile", label: "My Profile", icon: UserCircle },
  { to: "/worker/department", label: "My Department", icon: Building2 },
  { to: "/worker/wallet", label: "My Wallet", icon: Wallet },
  { to: "/worker/transactions", label: "Transaction History", icon: ReceiptText },
  { to: "/worker/withdraw", label: "Withdraw Money", icon: ArrowDownToLine },
  { to: "/worker/withdrawal-history", label: "Withdrawal History", icon: History },
  { to: "/worker/notifications", label: "Notifications", icon: Bell },
  { to: "/worker/change-password", label: "Change Password", icon: KeyRound },
];

export function WorkerLayout({ children, title, subtitle }) {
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

  const handleLogout = () => {
    logout();
    navigate("/worker/login");
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-civic-navy text-white">
        <div className="flex h-16 items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-200 hover:bg-white/10 lg:hidden"
              aria-label="Toggle worker navigation"
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/worker/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-white">
                <HardHat className="h-5 w-5" />
              </div>
              <div>
                <span className="text-base font-bold tracking-tight">
                  CivicPulse Workers Portal
                </span>
                <p className="hidden text-[11px] text-slate-300 sm:block">
                  Department Wallet &amp; Payout Account
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/worker/notifications"
              className="relative rounded-lg border border-white/20 p-2 text-slate-100 hover:bg-white/10"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <div className="hidden rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 sm:block text-right">
              <p className="text-xs font-semibold text-white">
                {user?.full_name || user?.username}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                WORKER{user?.department_name ? ` · ${user.department_name}` : ""}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-white hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside
          className={`fixed inset-y-0 left-0 top-16 z-20 w-64 transform border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <nav className="flex h-full flex-col justify-between p-4">
            <div className="space-y-1">
              {WORKER_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-emerald-600 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>

            <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] text-emerald-900">
              <p className="font-semibold">Independent Worker Portal</p>
              <p className="mt-0.5 text-emerald-800">
                Your wallet &amp; bank details are strictly isolated and encrypted.
              </p>
            </div>
          </nav>
        </aside>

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
