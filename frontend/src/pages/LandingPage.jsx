import React from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getHomeRouteForRole } from "../utils/formatters";

const FEATURES = [
  {
    icon: Activity,
    title: "Explainable 5-Factor Priority",
    desc: "Every complaint is transparently scored across Severity, Safety Risk, Public Exposure, Community Verification, and Complaint Age.",
  },
  {
    icon: MapPin,
    title: "Haversine Duplicate Detection",
    desc: "Automatically detects nearby unresolved issues within an admin-configured radius so citizens can link reports instead of fragmenting triage.",
  },
  {
    icon: Users,
    title: "Community Verification",
    desc: "Local residents confirm active issues, report worsening conditions, and upload corroborating evidence to elevate urgent hazards.",
  },
  {
    icon: Clock,
    title: "SLA Tracking & Escalation",
    desc: "Automated SLA deadlines per priority tier with multi-stage overdue escalations and real-time accountability alerts.",
  },
  {
    icon: CheckCircle2,
    title: "Citizen-Confirmed Closure",
    desc: "Issues marked resolved require authority evidence and stay pending until the reporting citizen verifies or reopens them.",
  },
  {
    icon: Sparkles,
    title: "Optional AI Triage Assist",
    desc: "Recommends categories, summaries, and responsible departments via Gemini API with seamless deterministic rule-engine fallback.",
  },
];

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-navy text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-civic-navy">
              CivicPulse 2.0
            </span>
          </div>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to={getHomeRouteForRole(user?.role)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-civic-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-civic-blue px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Citizen Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-civic-blue">
              Impact-Aware Civic Issue Intelligence &amp; Accountability
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-civic-navy sm:text-5xl">
              Smart civic reporting built for transparent municipal action.
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              CivicPulse 2.0 moves beyond passive complaint forms with explainable
              impact scoring, geospatial duplicate detection, community verification,
              automated SLA escalation, and citizen-confirmed resolution.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to={isAuthenticated ? getHomeRouteForRole(user?.role) : "/register"}
                className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Report an Issue
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={isAuthenticated ? "/map" : "/login"}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <MapPin className="h-4 w-4 text-civic-blue" />
                Explore Civic Map
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-slate-900">
            Core Accountability Architecture
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Designed around verified backend workflows for citizens, municipal departments, and city administrators.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="inline-flex rounded-lg border border-blue-100 bg-blue-50 p-2.5 text-civic-blue">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {f.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
