import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Broadcast,
  Buildings,
  CaretDown,
  CheckCircle,
  Clock,
  Compass,
  Crosshair,
  GitBranch,
  MapPin,
  Pulse,
  SealCheck,
  ShieldCheck,
  Sliders,
  Sparkle,
  Users,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "../context/AuthContext";
import { getHomeRouteForRole } from "../utils/formatters";
import { Modal } from "../components/Modal";
import { Button, ScrollReveal, TaglineReveal } from "../components/ui";
import {
  CIVIC_EASE,
  DURATION_LAYOUT,
  getStaggeredItemProps,
  mobileMenuDrawerVariants,
} from "../utils/motion";

const FEATURES = [
  {
    icon: Pulse,
    title: "Explainable 5 factor priority",
    desc: "Every complaint is transparently scored across Severity, Public Safety Risk, Exposure, Community Verification, and Complaint Age.",
  },
  {
    icon: Crosshair,
    title: "Haversine duplicate detection",
    desc: "Detects nearby unresolved issues within an admin configured radius so citizens can link reports instead of fragmenting triage.",
  },
  {
    icon: Users,
    title: "Community verification",
    desc: "Local residents confirm active issues, report worsening conditions, and upload corroborating evidence to elevate urgent hazards.",
  },
  {
    icon: Clock,
    title: "SLA tracking and escalation",
    desc: "Automated resolution deadlines per priority tier with multi stage overdue escalations and persistent in app alerts.",
  },
  {
    icon: SealCheck,
    title: "Citizen confirmed closure",
    desc: "Issues marked resolved require authority evidence and remain pending until the reporting citizen verifies or reopens them.",
  },
  {
    icon: Sparkle,
    title: "AI triage with rule fallback",
    desc: "Recommends categories, summaries, and responsible departments via Gemini API with deterministic local rule engine fallback.",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Geo tag and triage",
    desc: "Submit a complaint with coordinates, exposure context, and photos. AI assisted triage suggests category and checks nearby duplicates.",
  },
  {
    step: "02",
    title: "Score and dispatch",
    desc: "The 5 factor engine calculates urgency, routes the ticket to the right municipal department, and starts the SLA countdown.",
  },
  {
    step: "03",
    title: "Resolve and verify",
    desc: "Authorities upload resolution proof. Only the reporting citizen can confirm final closure or reopen disputed fixes.",
  },
];

const TIMELINE_STAGES = [
  {
    code: "01",
    name: "Reported",
    detail: "Ticket logged with coordinates, AI summary, and initial priority score.",
    tone: "bg-slate-100 text-slate-800 border-slate-200",
  },
  {
    code: "02",
    name: "Under review",
    detail: "Department screens location impact and checks community verifications.",
    tone: "bg-blue-50 text-civic-blue border-blue-200",
  },
  {
    code: "03",
    name: "Assigned",
    detail: "Dedicated municipal officer accepts accountability under the active SLA.",
    tone: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    code: "04",
    name: "In progress",
    detail: "Field repair underway with live SLA countdown and escalation guards.",
    tone: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    code: "05",
    name: "Pending confirmation",
    detail: "Authority submits resolution evidence and awaits citizen sign off.",
    tone: "bg-teal-50 text-teal-800 border-teal-200",
  },
  {
    code: "06",
    name: "Closed or reopened",
    detail: "Citizen confirms completion to close, or disputes with a reason to reopen.",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
];

const CITIZEN_BENEFITS = [
  "Clear visibility into how every complaint priority score is calculated",
  "One click duplicate linking so neighborhood reports strengthen a single case",
  "Community voting to confirm hazards or escalate worsening conditions",
  "Final authority over ticket closure through verified resolution review",
];

const AUTHORITY_BENEFITS = [
  "Priority sorted department queues that surface high safety hazards first",
  "Automated department routing mapped from configurable issue categories",
  "Deduplicated 3 stage SLA escalation alerts before deadlines slip",
  "Audit logged priority overrides, ward analytics, and resolution metrics",
];

const FAQS = [
  {
    q: "How is complaint priority calculated?",
    a: "CivicPulse scores every issue on a 100 point scale using five weighted factors: Severity (30%), Public Safety Risk (25%), Public Exposure (20%), Community Confirmation (15%), and Complaint Age (10%). Each ticket displays its full factor breakdown.",
  },
  {
    q: "What happens if multiple citizens report the same issue?",
    a: "Before submission, CivicPulse runs a Haversine spatial check within the configured radius (100m by default) for active complaints in the same category. Citizens can link their report to an existing primary ticket instead of creating fragmented duplicates.",
  },
  {
    q: "Can a department close a ticket without fixing the problem?",
    a: "No. Municipal authorities can only move a ticket to Resolved Pending Confirmation with required resolution notes and photo evidence. Only the reporting citizen can confirm closure or dispute and reopen the issue.",
  },
  {
    q: "Does the platform work if the Gemini API key is not configured?",
    a: "Yes. When Gemini API credentials are absent or unavailable, CivicPulse automatically falls back to its local deterministic keyword and risk rule engine while transparently reporting the analysis source.",
  },
  {
    q: "How do SLA deadlines and escalations operate?",
    a: "Each priority tier has a configurable resolution window (24h Critical, 48h High, 5d Medium, 7d Low). Active complaints past their deadline trigger stage deduplicated escalation records and notifications to officers and administrators.",
  },
  {
    q: "Who can access authority and administrator portals?",
    a: "Public registration creates Citizen accounts. Municipal Authority and Super Administrator accounts are provisioned and governed through role based access control and JWT authentication.",
  },
];

const MAP_ZONES = [
  {
    id: "roads",
    ref: "CP 2026 0104",
    title: "Collapsed culvert near school crossing",
    dept: "Roads & Bridges",
    priority: "CRITICAL",
    score: 91,
    sla: "24h SLA",
    x: "28%",
    y: "34%",
    dot: "#DC2626",
    factors: [
      { label: "Severity", value: 92 },
      { label: "Safety risk", value: 96 },
      { label: "Exposure", value: 88 },
      { label: "Community", value: 84 },
      { label: "Age", value: 45 },
    ],
  },
  {
    id: "drain",
    ref: "CP 2026 0118",
    title: "Uncovered stormwater manhole on 100ft Road",
    dept: "Stormwater & Drainage",
    priority: "HIGH",
    score: 76,
    sla: "48h SLA",
    x: "64%",
    y: "46%",
    dot: "#EA580C",
    factors: [
      { label: "Severity", value: 80 },
      { label: "Safety risk", value: 85 },
      { label: "Exposure", value: 78 },
      { label: "Community", value: 52 },
      { label: "Age", value: 30 },
    ],
  },
  {
    id: "light",
    ref: "CP 2026 0129",
    title: "Streetlight outage along transit walkway",
    dept: "Street Lighting",
    priority: "MEDIUM",
    score: 54,
    sla: "5d SLA",
    x: "48%",
    y: "70%",
    dot: "#D97706",
    factors: [
      { label: "Severity", value: 58 },
      { label: "Safety risk", value: 65 },
      { label: "Exposure", value: 52 },
      { label: "Community", value: 36 },
      { label: "Age", value: 22 },
    ],
  },
];

function LandingMenuToggle({ open }) {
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

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState("triage");
  const [selectedZoneId, setSelectedZoneId] = useState(MAP_ZONES[0].id);
  const [openFaq, setOpenFaq] = useState(0);
  const [legalModal, setLegalModal] = useState(null);

  const selectedZone = MAP_ZONES.find((z) => z.id === selectedZoneId) || MAP_ZONES[0];

  const navLinks = [
    { href: "#features", label: "Capabilities" },
    { href: "#how-it-works", label: "How it works" },
    { href: "#timeline", label: "Lifecycle" },
    { href: "#faq", label: "FAQ" },
  ];

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const reportTarget = isAuthenticated
    ? user?.role === "CITIZEN"
      ? "/citizen/report"
      : getHomeRouteForRole(user?.role)
    : "/register";

  const mapTarget = isAuthenticated ? "/map" : "/login";

  return (
    <div className="min-h-screen bg-civic-canvas text-slate-900">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-civic-blue focus:bg-white focus:px-3 focus:py-2 button-sm text-civic-navy shadow-floating"
      >
        Skip to main content
      </a>

      {/* Floating Translucent Header */}
      <div className="sticky top-3 z-30 mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
        <header className="flex h-16 items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/85 px-4 shadow-card backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 civic-focus md:hidden"
            >
              <LandingMenuToggle open={mobileMenuOpen} />
            </button>

            <Link to="/" className="flex items-center gap-2 rounded-lg p-1 civic-focus">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-navy text-white">
                <ShieldCheck className="h-5 w-5" weight="fill" />
              </div>
              <div>
                <span className="title-3 block font-semibold text-civic-navy">
                  CivicPulse 2.0
                </span>
                <span className="caption-5 hidden text-slate-500 sm:block">
                  Impact aware civic intelligence
                </span>
              </div>
            </Link>
          </div>

          <nav aria-label="Landing navigation" className="hidden items-center gap-1 md:flex">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 title-4 text-slate-600 transition duration-hover ease-civic hover:bg-slate-100 hover:text-slate-900 civic-focus"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link to={getHomeRouteForRole(user?.role)}>
                <Button variant="primary" size="sm" iconRight={ArrowRight}>
                  Open dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-lg border border-slate-200 bg-white px-3 py-2 button-sm text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 active:scale-[0.98] civic-focus sm:inline-flex"
                >
                  Sign in
                </Link>
                <Link to="/register">
                  <Button variant="accent" size="sm">
                    Citizen register
                  </Button>
                </Link>
              </>
            )}
          </div>
        </header>
      </div>

      {/* Full Height Blurred Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            variants={mobileMenuDrawerVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile menu"
            className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-white/95 p-4 backdrop-blur-xl md:hidden"
          >
            <div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-card">
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-navy text-white">
                    <ShieldCheck className="h-5 w-5" weight="fill" />
                  </div>
                  <span className="title-3 font-semibold text-civic-navy">CivicPulse 2.0</span>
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

              <nav className="mt-4 space-y-2">
                {navLinks.map((item, idx) => (
                  <motion.div
                    key={item.href}
                    {...getStaggeredItemProps(idx, navLinks.length)}
                  >
                    <a
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block rounded-xl border border-slate-200 bg-white px-4 py-3 title-4 text-slate-800 hover:bg-slate-50 civic-focus"
                    >
                      {item.label}
                    </a>
                  </motion.div>
                ))}
              </nav>
            </div>

            <div className="mt-6 grid gap-2">
              {isAuthenticated ? (
                <Link
                  to={getHomeRouteForRole(user?.role)}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-civic-navy px-4 py-3 button-sm text-white civic-focus"
                >
                  <span>Open dashboard</span>
                  <ArrowRight className="h-4 w-4" weight="bold" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 button-sm text-slate-800 civic-focus"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center rounded-xl bg-civic-blue px-4 py-3 button-sm text-white civic-focus"
                  >
                    Citizen register
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main id="landing-main">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pb-24 lg:pt-16">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: CIVIC_EASE }}
                className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-civic-sky px-3 py-1 caption-3 text-civic-blue"
              >
                <Broadcast className="h-4 w-4" weight="fill" />
                <span>Civic issue intelligence and SLA accountability</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.08, ease: CIVIC_EASE }}
                className="heading-3 sm:heading-2 lg:heading-1 mt-4 max-w-[680px] bg-gradient-to-r from-black to-[#666666] bg-clip-text text-transparent"
              >
                <span className="block">Public hazards prioritized</span>
                <span className="block">by real civic impact</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.16, ease: CIVIC_EASE }}
                className="body-3 mt-6 max-w-[680px] text-slate-600"
              >
                CivicPulse 2.0 replaces passive complaint queues with explainable five factor
                triage, spatial duplicate matching, community verification, automated SLA
                escalation, and citizen confirmed closure.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.24, ease: CIVIC_EASE }}
                className="mt-8 flex flex-wrap items-center gap-3"
              >
                <Link to={reportTarget}>
                  <Button variant="primary" size="lg" iconRight={ArrowRight}>
                    Report an issue
                  </Button>
                </Link>
                <Link to={mapTarget}>
                  <Button variant="secondary" size="lg" icon={MapPin}>
                    Explore civic map
                  </Button>
                </Link>
              </motion.div>

              {/* System Specification Proof Strip */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.32, ease: CIVIC_EASE }}
                className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4"
              >
                {[
                  { value: "5", label: "Scoring factors" },
                  { value: "100m", label: "Duplicate radius" },
                  { value: "24h", label: "Critical SLA" },
                  { value: "3", label: "Role portals" },
                ].map((spec) => (
                  <div
                    key={spec.label}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-card"
                  >
                    <p className="heading-6 font-mono text-civic-navy">{spec.value}</p>
                    <p className="caption-5 mt-1 text-slate-500">{spec.label}</p>
                  </div>
                ))}
              </motion.div>
            </div>

            {/* Interactive Civic Triage & Zone Map Visual */}
            <motion.div
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2, ease: CIVIC_EASE }}
              className="lg:col-span-6"
            >
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-floating">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-red-500" />
                    <span className="h-3 w-3 rounded-full bg-amber-500" />
                    <span className="h-3 w-3 rounded-full bg-emerald-500" />
                    <span className="ml-2 font-mono caption-4 text-slate-500">
                      {selectedZone.ref}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-civic-subtle p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewTab("triage")}
                      className={`rounded px-3 py-1 caption-3 transition duration-hover ease-civic civic-focus ${
                        previewTab === "triage"
                          ? "bg-white text-civic-navy shadow-card"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Priority engine
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab("map")}
                      className={`rounded px-3 py-1 caption-3 transition duration-hover ease-civic civic-focus ${
                        previewTab === "map"
                          ? "bg-white text-civic-navy shadow-card"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Zone map
                    </button>
                  </div>
                </div>

                {/* Selected Issue Header */}
                <div className="rounded-xl border border-slate-200 bg-civic-subtle p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="caption-3 uppercase tracking-wide text-civic-blue">
                      {selectedZone.dept}
                    </span>
                    <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 caption-3 text-slate-900">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: selectedZone.dot }}
                      />
                      <span>
                        {selectedZone.priority} ({selectedZone.score}/100)
                      </span>
                    </span>
                  </div>
                  <p className="title-3 mt-2 text-slate-900">{selectedZone.title}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-4 caption-5 text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" weight="bold" />
                      Target: {selectedZone.sla}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" weight="fill" />
                      Citizen confirmation required
                    </span>
                  </div>
                </div>

                {previewTab === "triage" ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="title-4 text-slate-900">
                        Explainable factor breakdown
                      </span>
                      <span className="caption-5 font-mono text-slate-500">
                        100 point scale
                      </span>
                    </div>
                    {selectedZone.factors.map((f) => (
                      <div key={f.label} className="space-y-1">
                        <div className="flex items-center justify-between caption-4">
                          <span className="text-slate-700">{f.label}</span>
                          <span className="font-mono text-slate-900">{f.value}/100</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <motion.div
                            key={`${selectedZone.id}-${f.label}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: f.value / 100 }}
                            transition={{ duration: 0.5, ease: CIVIC_EASE }}
                            style={{ transformOrigin: "left" }}
                            className="h-full w-full rounded-full bg-civic-blue"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="relative mt-4 h-64 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-4">
                    {/* Crisp SVG coordinate grid */}
                    <svg
                      className="absolute inset-0 h-full w-full text-slate-200"
                      aria-hidden="true"
                    >
                      <defs>
                        <pattern
                          id="civic-grid"
                          width="32"
                          height="32"
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d="M 32 0 L 0 0 0 32"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1"
                          />
                        </pattern>
                      </defs>
                      <rect width="100%" height="100%" fill="url(#civic-grid)" />
                    </svg>

                    {MAP_ZONES.map((zone) => {
                      const active = zone.id === selectedZone.id;
                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => setSelectedZoneId(zone.id)}
                          style={{ left: zone.x, top: zone.y }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white p-2 shadow-elevated transition duration-hover ease-civic civic-focus ${
                            active ? "scale-125 ring-4 ring-blue-200" : "hover:scale-110"
                          }`}
                          aria-label={`Inspect ${zone.title}`}
                        >
                          <span
                            className="block h-3 w-3 rounded-full"
                            style={{ backgroundColor: zone.dot }}
                          />
                        </button>
                      );
                    })}

                    <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 backdrop-blur-sm">
                      <span className="caption-4 text-slate-700">
                        Select a pin to inspect priority scoring
                      </span>
                      <span className="font-mono caption-5 text-civic-blue">
                        100m Haversine check
                      </span>
                    </div>
                  </div>
                )}

                {/* Sample selector pills */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {MAP_ZONES.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => setSelectedZoneId(z.id)}
                      className={`rounded-lg border px-3 py-1 caption-4 transition duration-hover ease-civic civic-focus ${
                        z.id === selectedZone.id
                          ? "border-civic-navy bg-civic-navy text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {z.priority}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Platform Features & AI Capabilities */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="max-w-2xl">
              <p className="caption-3 uppercase tracking-wider text-civic-blue">
                Platform capabilities
              </p>
              <h2 className="heading-4 mt-2 text-civic-navy">
                Built for transparent municipal execution
              </h2>
              <p className="body-6 mt-2 text-slate-600">
                Every workflow connects citizen reporting, automated prioritization, and
                accountable department action.
              </p>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <ScrollReveal key={feat.title} delay={idx * 0.06}>
                  <div className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-card transition duration-hover ease-civic hover:border-civic-blue hover:shadow-elevated">
                    <div className="inline-flex rounded-lg border border-blue-200 bg-civic-sky p-2 text-civic-blue">
                      <Icon className="h-5 w-5" weight="duotone" />
                    </div>
                    <h3 className="title-3 mt-4 text-slate-900">{feat.title}</h3>
                    <p className="body-6 mt-2 text-slate-600">{feat.desc}</p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Mandatory Tagline Reveal Section (B11) */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-200 bg-white px-6 py-16 shadow-card sm:px-12">
            <p className="caption-3 mb-4 uppercase tracking-wider text-civic-blue">
              Accountability principle
            </p>
            <TaglineReveal
              lines={[
                "Every civic hazard scored transparently.",
                "Every resolution verified by citizens.",
              ]}
            />
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="max-w-2xl">
              <p className="caption-3 uppercase tracking-wider text-civic-blue">
                How it works
              </p>
              <h2 className="heading-4 mt-2 text-civic-navy">
                Three steps from hazard report to verified fix
              </h2>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {HOW_IT_WORKS.map((item, idx) => (
              <ScrollReveal key={item.step} delay={idx * 0.08}>
                <div className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                  <span className="inline-flex rounded-lg border border-slate-200 bg-civic-subtle px-3 py-1 font-mono caption-3 text-civic-navy">
                    Step {item.step}
                  </span>
                  <h3 className="title-2 mt-4 text-slate-900">{item.title}</h3>
                  <p className="body-6 mt-2 text-slate-600">{item.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Complaint Accountability Timeline */}
        <section id="timeline" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="caption-3 uppercase tracking-wider text-civic-blue">
                  Complaint accountability timeline
                </p>
                <h2 className="heading-4 mt-2 text-civic-navy">
                  Closed loop lifecycle with zero silent closures
                </h2>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 caption-4 text-rose-800">
                <GitBranch className="h-4 w-4" weight="bold" />
                <span>Citizen dispute triggers automatic Reopened SLA cycle</span>
              </div>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TIMELINE_STAGES.map((stage, idx) => (
              <ScrollReveal key={stage.code} delay={idx * 0.05}>
                <div className="h-full rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono caption-3 text-slate-500">
                      Stage {stage.code}
                    </span>
                    <span className={`rounded-lg border px-2 py-1 caption-4 ${stage.tone}`}>
                      {stage.name}
                    </span>
                  </div>
                  <p className="body-6 mt-3 text-slate-600">{stage.detail}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Benefits for Citizens & Authorities */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-2">
            <ScrollReveal>
              <div className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg border border-blue-200 bg-civic-sky p-2 text-civic-blue">
                    <Compass className="h-5 w-5" weight="duotone" />
                  </div>
                  <div>
                    <p className="caption-3 uppercase tracking-wide text-civic-blue">
                      For residents
                    </p>
                    <h3 className="heading-6 text-slate-900">Citizen accountability</h3>
                  </div>
                </div>
                <ul className="mt-6 space-y-3">
                  {CITIZEN_BENEFITS.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-3 body-6 text-slate-700">
                      <CheckCircle
                        className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                        weight="fill"
                      />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.1}>
              <div className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg border border-slate-200 bg-civic-subtle p-2 text-civic-navy">
                    <Buildings className="h-5 w-5" weight="duotone" />
                  </div>
                  <div>
                    <p className="caption-3 uppercase tracking-wide text-civic-navy">
                      For municipal teams
                    </p>
                    <h3 className="heading-6 text-slate-900">Authority operations</h3>
                  </div>
                </div>
                <ul className="mt-6 space-y-3">
                  {AUTHORITY_BENEFITS.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-3 body-6 text-slate-700">
                      <Sliders
                        className="mt-0.5 h-5 w-5 shrink-0 text-civic-blue"
                        weight="duotone"
                      />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center">
              <p className="caption-3 uppercase tracking-wider text-civic-blue">
                Frequently asked questions
              </p>
              <h2 className="heading-4 mt-2 text-civic-navy">
                Operational details and governance
              </h2>
            </div>
          </ScrollReveal>

          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left civic-focus rounded-lg p-1"
                  >
                    <span className="title-3 text-slate-900">{item.q}</span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.3, ease: CIVIC_EASE }}
                      className="shrink-0 text-slate-500"
                    >
                      <CaretDown className="h-5 w-5" weight="bold" />
                    </motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.3, ease: CIVIC_EASE }}
                        className="mt-3 px-1 body-6 text-slate-600"
                      >
                        {item.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="rounded-3xl border border-civic-navy bg-civic-navy px-6 py-12 text-white shadow-floating sm:px-12">
              <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-xl">
                  <h2 className="heading-4 text-white">
                    Report neighborhood issues with verifiable accountability
                  </h2>
                  <p className="body-3 mt-3 text-slate-300">
                    Create a citizen account to submit geo tagged reports, verify active
                    hazards, and confirm municipal resolutions.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link to={reportTarget}>
                    <Button variant="accent" size="lg" iconRight={ArrowRight}>
                      Report an issue
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      Sign in
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* Footer */}
      <footer className="mx-auto max-w-7xl px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-navy text-white">
              <ShieldCheck className="h-5 w-5" weight="fill" />
            </div>
            <div>
              <p className="title-4 text-civic-navy font-semibold">CivicPulse 2.0</p>
              <p className="caption-5 text-slate-500">
                Civic issue intelligence and municipal accountability
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 caption-4 text-slate-600">
            <Link to="/login" className="hover:text-civic-blue civic-focus rounded">
              Portal sign in
            </Link>
            <Link to="/register" className="hover:text-civic-blue civic-focus rounded">
              Citizen registration
            </Link>
            <button
              type="button"
              onClick={() => setLegalModal("privacy")}
              className="hover:text-civic-blue civic-focus rounded"
            >
              Privacy policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal("terms")}
              className="hover:text-civic-blue civic-focus rounded"
            >
              Terms of service
            </button>
          </div>
        </div>
      </footer>

      <Modal
        open={Boolean(legalModal)}
        title={legalModal === "privacy" ? "Privacy Policy" : "Terms of Service"}
        onClose={() => setLegalModal(null)}
      >
        {legalModal === "privacy" ? (
          <div className="space-y-3 body-6 text-slate-600">
            <p>
              CivicPulse 2.0 stores account contact information, submitted complaint
              descriptions, uploaded photographic evidence, and GPS coordinates strictly
              to route municipal repairs and verify resolution outcomes.
            </p>
            <p>
              Community verification votes are stored per citizen account to prevent
              duplicate voting and maintain transparent triage audit trails.
            </p>
          </div>
        ) : (
          <div className="space-y-3 body-6 text-slate-600">
            <p>
              Citizens agree to submit accurate civic infrastructure reports and genuine
              on site verification feedback. Municipal authorities and administrators are
              bound by immutable audit logging for status transitions and priority overrides.
            </p>
            <p>
              Heuristic priority scores act as operational decision support indicators and
              do not replace emergency dispatch services.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
