import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Crosshair,
  Link2,
  Sparkles,
  Upload,
} from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { CivicMap } from "../components/CivicMap";
import { ErrorBanner } from "../components/LoadingState";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";

export function ReportIssuePage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    latitude: "12.971600",
    longitude: "77.594600",
    address: "",
    ward: "",
    location_type: "RESIDENTIAL",
    near_sensitive_zone: false,
    duplicate_of: "",
  });
  const [files, setFiles] = useState([]);
  const [aiResult, setAiResult] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [checkingDups, setCheckingDups] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [geoStatus, setGeoStatus] = useState("");

  useEffect(() => {
    metaApi
      .getCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats.length && !form.category) {
          setForm((prev) => ({ ...prev, category: String(cats[0].id) }));
        }
      })
      .catch((err) => setError(getApiErrorMessage(err, "Failed to load issue categories.")));
  }, []);

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setGeoStatus("Browser GPS unavailable. Click anywhere on the map to pick coordinates.");
      return;
    }
    setGeoStatus("Requesting GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        setGeoStatus(`GPS locked: ${lat}, ${lng}`);
      },
      () => {
        setGeoStatus("Location permission denied. Click on the map or enter coordinates manually.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAiAnalyze = async () => {
    if (!form.title.trim() && !form.description.trim()) {
      setError("Enter a title or description before running AI classification.");
      return;
    }
    setError("");
    setAnalyzing(true);
    try {
      const res = await complaintsApi.analyze({
        title: form.title,
        description: form.description,
      });
      setAiResult(res);
      if (res.suggested_category_id) {
        setForm((prev) => ({
          ...prev,
          category: String(res.suggested_category_id),
        }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Classification suggestion failed."));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCheckDuplicates = async () => {
    if (!form.category || !form.latitude || !form.longitude) return;
    setCheckingDups(true);
    setError("");
    try {
      const res = await complaintsApi.checkDuplicates({
        category: Number(form.category),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      setDuplicates(res.matches || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Duplicate check failed."));
    } finally {
      setCheckingDups(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title.trim());
      fd.append("description", form.description.trim());
      fd.append("category", form.category);
      fd.append("latitude", form.latitude);
      fd.append("longitude", form.longitude);
      fd.append("address", form.address.trim());
      fd.append("ward", form.ward.trim());
      fd.append("location_type", form.location_type);
      fd.append("near_sensitive_zone", form.near_sensitive_zone ? "true" : "false");
      if (form.duplicate_of) {
        fd.append("duplicate_of", form.duplicate_of);
      }
      files.forEach((f) => fd.append("uploaded_images", f));

      const created = await complaintsApi.create(fd);
      navigate(`/complaints/${created.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to submit complaint."));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPos =
    form.latitude && form.longitude
      ? [Number(form.latitude), Number(form.longitude)]
      : null;

  return (
    <AppLayout
      title="Report a Civic Issue"
      subtitle="Submit geo-tagged infrastructure issues with explainable impact scoring and duplicate detection"
    >
      <div className="mb-4">
        <ErrorBanner message={error} />
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        {/* Left Form */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              1. Issue Description &amp; AI Triage Assist
            </h2>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Issue Title
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Open manhole near City School crossing"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-civic-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Detailed Description
              </label>
              <textarea
                rows={4}
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe severity, hazards, traffic/pedestrian exposure, and landmarks..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-civic-blue focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleAiAnalyze}
                disabled={analyzing}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-civic-blue hover:bg-blue-100 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {analyzing ? "Analyzing..." : "Suggest Category & Department"}
              </button>
              <span className="text-xs text-slate-500">
                Uses Gemini API when configured, or deterministic rule engine fallback.
              </span>
            </div>

            {aiResult && (
              <div className="rounded-lg border border-blue-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-civic-navy">
                    Recommended: {aiResult.suggested_category_name} →{" "}
                    {aiResult.suggested_department_name}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 border border-slate-200">
                    Source: {aiResult.analysis_source}
                  </span>
                </div>
                <p className="text-slate-600">{aiResult.explanation}</p>
                <p className="text-[11px] italic text-slate-500">
                  {aiResult.disclaimer}
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Issue Category
                </label>
                <select
                  required
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.department_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Exposure Zone Type
                </label>
                <select
                  value={form.location_type}
                  onChange={(e) => setForm({ ...form, location_type: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="RESIDENTIAL">Residential Area</option>
                  <option value="MAIN_ROAD">Main Road / Arterial Junction</option>
                  <option value="SCHOOL_HOSPITAL">Near School / Hospital</option>
                  <option value="COMMERCIAL">Commercial / Market Zone</option>
                  <option value="INDUSTRIAL">Industrial Zone</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.near_sensitive_zone}
                onChange={(e) =>
                  setForm({ ...form, near_sensitive_zone: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-civic-blue"
              />
              Located near a school, hospital, transit hub, or high-footfall crossing
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              2. Supporting Photographic Evidence
            </h2>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-civic-blue">
              <Upload className="h-6 w-6 text-slate-400" />
              <span className="mt-2 text-xs font-semibold text-slate-700">
                Click to select JPG, PNG, or WEBP images (max 5 MB each)
              </span>
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className="hidden"
              />
            </label>
            {files.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-600">
                {files.map((f, i) => (
                  <li key={i}>
                    • {f.name} ({(f.size / 1024).toFixed(0)} KB)
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right Location & Duplicates */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                3. Location &amp; Duplicate Check
              </h2>
              <button
                type="button"
                onClick={handleUseGPS}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Crosshair className="h-3.5 w-3.5 text-civic-blue" />
                Use My GPS
              </button>
            </div>

            {geoStatus && <p className="text-xs text-slate-600">{geoStatus}</p>}

            <CivicMap
              height="250px"
              selectable
              selectedPosition={selectedPos}
              onSelectLocation={(lat, lng) =>
                setForm((prev) => ({
                  ...prev,
                  latitude: String(lat),
                  longitude: String(lng),
                }))
              }
            />
            <p className="text-[11px] text-slate-500">
              Click anywhere on the map to place the pin, or enter coordinates manually below.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Latitude
                </label>
                <input
                  type="number"
                  step="0.000001"
                  required
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Longitude
                </label>
                <input
                  type="number"
                  step="0.000001"
                  required
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Street Address / Landmark
              </label>
              <input
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="e.g. 100 Feet Road, Near Metro Gate"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Municipal Ward / Zone
              </label>
              <input
                type="text"
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
                placeholder="e.g. Ward 12 - Indiranagar"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={handleCheckDuplicates}
              disabled={checkingDups}
              className="w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              {checkingDups
                ? "Checking Haversine Radius..."
                : "Check for Nearby Duplicate Issues"}
            </button>

            {duplicates.length > 0 && (
              <div className="space-y-2 rounded-lg border border-orange-200 bg-orange-50 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-900">
                  <AlertTriangle className="h-4 w-4" />
                  {duplicates.length} similar unresolved complaint(s) nearby:
                </div>
                {duplicates.map((d) => (
                  <div
                    key={d.id}
                    className="rounded border border-orange-200 bg-white p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-civic-navy">
                        {d.reference_id} ({d.distance_meters}m away)
                      </span>
                      <PriorityBadge level={d.priority_level} />
                    </div>
                    <p className="font-medium text-slate-900">{d.title}</p>
                    <div className="flex items-center justify-between pt-1">
                      <StatusBadge status={d.status} />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            duplicate_of:
                              prev.duplicate_of === String(d.id) ? "" : String(d.id),
                          }))
                        }
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 font-semibold ${
                          form.duplicate_of === String(d.id)
                            ? "bg-civic-navy text-white"
                            : "border border-slate-300 bg-slate-50 text-slate-700"
                        }`}
                      >
                        <Link2 className="h-3 w-3" />
                        {form.duplicate_of === String(d.id)
                          ? "Linked to This Issue"
                          : "Link as Duplicate"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-civic-navy px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? "Submitting Complaint..." : "Submit Civic Complaint"}
            </button>
          </div>
        </div>
      </form>
    </AppLayout>
  );
}
