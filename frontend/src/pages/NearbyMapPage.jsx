import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Crosshair, MapPin } from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { CivicMap } from "../components/CivicMap";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card, CardGridSkeleton } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";

export function NearbyMapPage() {
  const toast = useToast();
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [radiusMeters, setRadiusMeters] = useState("10000");
  const [userLocation, setUserLocation] = useState(null);
  const [focusedId, setFocusedId] = useState(null);
  const [focusCenter, setFocusCenter] = useState([12.9716, 77.6146]);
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
      if (statusFilter) params.status = statusFilter;
      if (userLocation) {
        params.lat = userLocation[0];
        params.lng = userLocation[1];
        params.radius = Number(radiusMeters) || 10000;
      }
      const res = await complaintsApi.nearby(params);
      const list = res.results || [];
      setComplaints(list);
      if (!userLocation && list.length > 0) {
        const firstLat = Number(list[0].latitude);
        const firstLng = Number(list[0].longitude);
        if (!Number.isNaN(firstLat) && !Number.isNaN(firstLng)) {
          setFocusCenter([firstLat, firstLng]);
        }
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load civic map issues."));
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, priorityFilter, statusFilter, userLocation, radiusMeters]);

  useEffect(() => {
    loadNearby();
  }, [loadNearby]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      toast.warning("Browser geolocation is unavailable.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = [pos.coords.latitude, pos.coords.longitude];
        setUserLocation(coords);
        setFocusCenter(coords);
        toast.info("Centered map near your GPS location.", "GPS locked");
      },
      () => {
        toast.warning("GPS permission declined; showing city wide map.");
      }
    );
  };

  const resetFilters = () => {
    setCategoryFilter("");
    setPriorityFilter("");
    setStatusFilter("");
    setUserLocation(null);
    setFocusedId(null);
  };

  return (
    <AppLayout
      title="Civic Issue Map and Community Verification"
      subtitle="Explore reported infrastructure issues by priority color, filter by location radius, and inspect active tickets"
    >
      {/* Filters & Legend */}
      <Card padding="md" className="mb-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
          >
            <option value="">All priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
          >
            <option value="">All statuses</option>
            <option value="REPORTED">Reported</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED_PENDING_CONFIRMATION">
              Awaiting Confirmation
            </option>
            <option value="REOPENED">Reopened</option>
            <option value="CLOSED">Closed</option>
          </select>

          {userLocation ? (
            <select
              aria-label="Search radius"
              value={radiusMeters}
              onChange={(e) => setRadiusMeters(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
            >
              <option value="1000">Within 1 km</option>
              <option value="3000">Within 3 km</option>
              <option value="5000">Within 5 km</option>
              <option value="10000">Within 10 km</option>
              <option value="25000">Within 25 km</option>
            </select>
          ) : (
            <div className="hidden lg:block" />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={Crosshair}
              onClick={handleLocateMe}
              className="flex-1"
            >
              Center near me
            </Button>
            {(categoryFilter || priorityFilter || statusFilter || userLocation) && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                Reset
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 caption-4 text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-red-600" /> Critical
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-orange-600" /> High
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-amber-600" /> Medium
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-slate-500" /> Low
            </span>
          </div>
          <span className="font-mono caption-5 text-slate-500">
            Showing {complaints.length} issue(s)
          </span>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadNearby} />
        </div>
      )}

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : (
        <div className="space-y-6">
          <CivicMap
            complaints={complaints}
            center={focusCenter}
            zoom={focusedId ? 15 : 13}
            selectedComplaintId={focusedId}
            height="460px"
          />

          {complaints.length === 0 ? (
            <EmptyState
              title="No civic issues match your map filters"
              description="Reset filters or expand your GPS search radius to view more neighborhood issues."
              action={
                <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                  Reset map filters
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {complaints.map((c) => {
                const isFocused = focusedId === c.id;
                return (
                  <div
                    key={c.id}
                    onMouseEnter={() => {
                      const lat = Number(c.latitude);
                      const lng = Number(c.longitude);
                      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
                        setFocusedId(c.id);
                        setFocusCenter([lat, lng]);
                      }
                    }}
                    className={`rounded-2xl border bg-white p-4 shadow-card transition duration-hover ease-civic ${
                      isFocused ? "border-civic-blue shadow-elevated" : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono caption-3 text-civic-navy">
                        {c.reference_id}
                      </span>
                      <PriorityBadge
                        level={c.effective_priority_level}
                        score={c.priority_score}
                      />
                    </div>
                    <h3 className="title-4 mt-2 line-clamp-2 text-slate-900">
                      {c.title}
                    </h3>
                    <p className="caption-5 mt-1 flex items-center gap-1 text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0" weight="bold" />
                      <span className="truncate">{c.address}</span>
                    </p>
                    {typeof c.distance_meters === "number" && (
                      <p className="caption-4 mt-1 font-mono text-civic-blue">
                        {c.distance_meters} m away
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={c.status} />
                      <Link
                        to={`/complaints/${c.id}`}
                        className="inline-flex items-center gap-1 button-xsm text-civic-blue hover:underline civic-focus rounded"
                      >
                        <span>Inspect</span>
                        <ArrowRight className="h-3.5 w-3.5" weight="bold" />
                      </Link>
                    </div>
                    <p className="caption-5 mt-2 text-slate-500">
                      {c.verifications_count} verification(s) | {c.linked_reports_count}{" "}
                      linked
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
