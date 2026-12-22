import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Crosshair, MapPin } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { CivicMap } from "../components/CivicMap";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";

export function NearbyMapPage() {
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [userLocation, setUserLocation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    metaApi.getCategories().then(setCategories).catch(() => {});
  }, []);

  const loadNearby = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (categoryFilter) params.category = categoryFilter;
      if (priorityFilter) params.priority_level = priorityFilter;
      if (userLocation) {
        params.lat = userLocation[0];
        params.lng = userLocation[1];
        params.radius = 10000;
      }
      const res = await complaintsApi.nearby(params);
      setComplaints(res.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load civic map issues."));
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, priorityFilter, userLocation]);

  useEffect(() => {
    loadNearby();
  }, [loadNearby]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
      },
      () => {
        setError("GPS permission declined; showing city-wide map.");
      }
    );
  };

  return (
    <AppLayout
      title="Civic Issue Map & Community Verification"
      subtitle="Explore reported infrastructure issues by priority color and verify nearby hazards"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Crosshair className="h-4 w-4 text-civic-blue" />
            Center Near Me
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Critical
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> High
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Medium
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Low
          </span>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadNearby} />

      {loading ? (
        <LoadingSpinner label="Loading civic map..." />
      ) : (
        <div className="space-y-6">
          <CivicMap
            complaints={complaints}
            center={userLocation || [12.9716, 77.6146]}
            height="460px"
          />

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {complaints.map((c) => (
              <Link
                key={c.id}
                to={`/complaints/${c.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-civic-blue"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-civic-navy">
                    {c.reference_id}
                  </span>
                  <PriorityBadge
                    level={c.effective_priority_level}
                    score={c.priority_score}
                  />
                </div>
                <h3 className="mt-2 line-clamp-2 text-sm font-semibold text-slate-900">
                  {c.title}
                </h3>
                <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {c.address}
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                  <StatusBadge status={c.status} />
                  <span className="text-slate-500">
                    {c.verifications_count} verifications · {c.linked_reports_count} linked
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
