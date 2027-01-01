import React, { createContext, useContext, useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownToLine,
  Bell,
  Buildings,
  ChartBar,
  ClipboardText,
  Clock,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  SidebarSimple,
  SignOut,
  SquaresFour,
  UserCircle,
  Users,
  Wallet,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import {
  CIVIC_EASE,
  DURATION_LAYOUT,
  getStaggeredItemProps,
  mobileMenuDrawerVariants,
  pageTransitionVariants,
} from "../utils/motion";

const LayoutShellContext = createContext({ isInsideShell: false });

function getNavItems(role) {
  if (role === "ADMIN") {
    return [
      { to: "/admin/dashboard", label: "Admin Overview", icon: LayoutDashboard },
      { to: "/admin/analytics", label: "City Analytics", icon: BarChart3 },
      { to: "/admin/complaints", label: "All Complaints", icon: ClipboardList },
      { to: "/admin/users", label: "Users & Authorities", icon: Users },
      { to: "/admin/departments", label: "Departments", icon: Building2 },
      { to: "/admin/categories", label: "Issue Categories", icon: FolderKanban },
      { to: "/admin/sla", label: "SLA & Escalation", icon: Clock },
      { to: "/map", label: "Civic Hotspot Map", icon: MapPin },
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/profile", label: "My Profile", icon: UserCircle },
    ];
  }
  if (role === "AUTHORITY") {
    return [
      { to: "/authority/dashboard", label: "Authority Dashboard", icon: LayoutDashboard },
      { to: "/authority/complaints", label: "Department Queue", icon: ClipboardList },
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
    { to: "/map", label: "Nearby Issues Map", icon: MapPin },
    { to: "/notifications", label: "Notifications", icon: Bell },
    { to: "/profile", label: "My Profile", icon: UserCircle },
  ];
}

function MenuToggleIcon({ open }) {
  return (
    <div className="relative flex h-5 w-5 flex-col items-center justify-center" aria-hidden="true">
      <motion.span
        animate={open ? { rotate: 45, y: 0 } : { rotate: 0, y: -4 }}
        transition={{ duration: DURATION_LAYOUT, ease: CIVIC_EASE }}
        className="absolute h-0.5 w-4 rounded-full bg-slate-700"
      />
      <motion.span
        animate={open ? { opacity: 0, scaleX: 0.4 } : { opacity: 1, scaleX: 1 }}
        transition={{ duration: 0.3, ease: CIVIC_EASE }}
        className="absolute h-0.5 w-4 rounded-full bg-slate-700"
      />
      <motion.span
        animate={open ? { rotate: -45, y: 0 } : { rotate: 0, y: 4 }}
        transition={{ duration: DURATION_LAYOUT, ease: CIVIC_EASE }}
        className="absolute h-0.5 w-4 rounded-full bg-slate-700"
      />
    </div>
  );
}

function PageHeader({ title, subtitle }) {
  if (!title && !subtitle) return null;
  return (
    <div className="mb-6">
      {title && <h1 className="heading-5 text-slate-900">{title}</h1>}
      {subtitle && <p className="body-6 mt-1 text-slate-600">{subtitle}</p>}
    </div>
  );
}

export function AppLayoutShell() {
  const { user, logout } = useAuth();
  const { unreadCount, refreshUnreadCount } = useNotifications();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const navItems = getNavItems(user?.role);

  useEffect(() => {
    setMobileMenuOpen(false);
    refreshUnreadCount();
  }, [location.pathname, refreshUnreadCount]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    setMobileMenuOpen(false);
    logout();
    toast.info("You have signed out of CivicPulse 2.0.", "Signed out");
    navigate("/login");
  };

  return (
    <LayoutShellContext.Provider value={{ isInsideShell: true }}>
      <div className="min-h-screen bg-civic-canvas text-slate-900">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-civic-blue focus:bg-white focus:px-3 focus:py-2 button-sm text-civic-navy shadow-floating"
        >
          Skip to main content
        </a>

        {/* Floating Translucent Top Navigation Bar (B7) */}
        <div className="sticky top-3 z-30 mx-4 pt-3 lg:mx-6">
          <header className="mx-auto flex h-16 max-w-screen-2xl items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/85 px-4 shadow-card backdrop-blur-md">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 active:scale-[0.98] civic-focus lg:hidden"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
              >
                <MenuToggleIcon open={mobileMenuOpen} />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                className="hidden items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 active:scale-[0.98] civic-focus lg:inline-flex"
                aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                <SidebarSimple className="h-4 w-4" weight="bold" />
              </button>

              <Link
                to="/"
                className="flex items-center gap-2 rounded-lg p-1 civic-focus min-w-0"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-civic-navy text-white">
                  <ShieldCheck className="h-5 w-5" weight="fill" />
                </div>
                <div className="min-w-0">
                  <span className="title-3 block truncate text-civic-navy font-semibold">
                    CivicPulse 2.0
                  </span>
                  <p className="caption-5 hidden truncate text-slate-500 sm:block">
                    Impact aware civic intelligence
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/notifications"
                className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 active:scale-[0.98] civic-focus"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                title="Notifications"
              >
                <Bell className="h-4 w-4" weight="bold" />
                {unreadCount > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center rounded-full bg-red-600 px-2 py-0.5 caption-3 text-white font-mono">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>

              <Link
                to="/profile"
                className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-civic-subtle px-3 py-1 transition duration-hover ease-civic hover:bg-slate-100 civic-focus sm:flex"
              >
                <div className="text-right">
                  <p className="caption-3 text-slate-900">
                    {user?.full_name || user?.username}
                  </p>
                  <p className="caption-4 uppercase tracking-wide text-civic-blue">
                    {user?.role}
                    {user?.department_name ? ` | ${user.department_name}` : ""}
                  </p>
                </div>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 button-xsm text-slate-700 transition duration-hover ease-civic hover:bg-slate-100 active:scale-[0.98] civic-focus"
              >
                <SignOut className="h-4 w-4" weight="bold" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </header>
        </div>

        {/* Full Height Mobile Navigation Drawer (B7) */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              variants={mobileMenuDrawerVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-white/95 p-4 backdrop-blur-xl lg:hidden"
            >
              <div>
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-card">
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-navy text-white">
                      <ShieldCheck className="h-5 w-5" weight="fill" />
                    </div>
                    <div>
                      <p className="title-3 font-semibold text-civic-navy">CivicPulse 2.0</p>
                      <p className="caption-5 text-slate-500">
                        {user?.full_name || user?.username} ({user?.role})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 civic-focus"
                  >
                    <X className="h-5 w-5" weight="bold" />
                  </button>
                </div>

                <nav aria-label="Mobile routes" className="mt-4 space-y-2">
                  {navItems.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.to}
                        {...getStaggeredItemProps(idx, navItems.length)}
                      >
                        <NavLink
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center justify-between gap-3 rounded-xl border px-4 py-3 title-4 transition duration-hover ease-civic civic-focus ${
                              isActive
                                ? "border-civic-navy bg-civic-navy text-white shadow-card"
                                : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                            }`
                          }
                        >
                          <span className="flex items-center gap-3">
                            <Icon className="h-5 w-5 shrink-0" weight="bold" />
                            <span>{item.label}</span>
                          </span>
                          {item.to === "/notifications" && unreadCount > 0 && (
                            <span className="rounded-full bg-red-600 px-2 py-0.5 caption-3 text-white font-mono">
                              {unreadCount}
                            </span>
                          )}
                        </NavLink>
                      </motion.div>
                    );
                  })}
                </nav>
              </div>

              <div className="mt-6 space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-civic-subtle p-4">
                  <p className="caption-3 text-slate-800">Accountability SLA Targets</p>
                  <p className="caption-5 mt-1 text-slate-600">
                    Critical 24h, High 48h, Medium 5d, Low 7d
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 button-sm text-slate-800 hover:bg-slate-100 civic-focus"
                >
                  <SignOut className="h-4 w-4" weight="bold" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Workspace Shell */}
        <div className="mx-auto flex max-w-screen-2xl gap-6 px-4 py-6 lg:px-6">
          {/* Desktop Persistent Sidebar */}
          <aside
            aria-label="Primary navigation"
            className={`hidden shrink-0 lg:block ${sidebarCollapsed ? "w-20" : "w-64"}`}
          >
            <div className="sticky top-24 flex flex-col gap-4">
              <nav className="rounded-2xl border border-slate-200 bg-white p-2 shadow-card">
                <ul className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          title={sidebarCollapsed ? item.label : undefined}
                          className={({ isActive }) =>
                            `relative flex items-center gap-3 rounded-lg px-3 py-2 title-4 transition duration-hover ease-civic civic-focus ${
                              sidebarCollapsed ? "justify-center" : ""
                            } ${
                              isActive
                                ? "text-white"
                                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              {isActive && (
                                <motion.span
                                  layoutId="desktop-nav-pill"
                                  transition={{
                                    duration: DURATION_LAYOUT,
                                    ease: CIVIC_EASE,
                                  }}
                                  className="absolute inset-0 rounded-lg bg-civic-navy shadow-card"
                                />
                              )}
                              <Icon
                                className="relative z-10 h-4 w-4 shrink-0"
                                weight={isActive ? "fill" : "regular"}
                              />
                              {!sidebarCollapsed && (
                                <span className="relative z-10 flex-1 truncate">
                                  {item.label}
                                </span>
                              )}
                              {!sidebarCollapsed &&
                                item.to === "/notifications" &&
                                unreadCount > 0 && (
                                  <span
                                    className={`relative z-10 rounded-full px-2 py-0.5 caption-4 font-mono ${
                                      isActive
                                        ? "bg-white/20 text-white"
                                        : "bg-red-50 text-red-700"
                                    }`}
                                  >
                                    {unreadCount}
                                  </span>
                                )}
                            </>
                          )}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              {!sidebarCollapsed && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <p className="caption-3 text-slate-900">Accountability SLA</p>
                  <p className="caption-5 mt-1 text-slate-600">
                    Critical 24h, High 48h, Medium 5d, Low 7d
                  </p>
                </div>
              )}
            </div>
          </aside>

          {/* Animated Route Outlet */}
          <main id="main-content" className="min-w-0 flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                variants={pageTransitionVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                {outlet}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </LayoutShellContext.Provider>
  );
}

/**
 * Backward compatible page wrapper used by existing pages.
 * Inside AppLayoutShell (Outlet), renders only the page header and body
 * without duplicating the persistent header or sidebar.
 */
export function AppLayout({ children, title, subtitle }) {
  const { isInsideShell } = useContext(LayoutShellContext);

  if (isInsideShell) {
    return (
      <>
        <PageHeader title={title} subtitle={subtitle} />
        {children}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-civic-canvas p-4 lg:p-8">
      <div className="mx-auto max-w-screen-2xl">
        <PageHeader title={title} subtitle={subtitle} />
        {children}
      </div>
    </div>
  );
}
