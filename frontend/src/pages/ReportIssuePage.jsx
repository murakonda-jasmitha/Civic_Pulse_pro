import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle,
  Crosshair,
  Images,
  LinkSimple,
  MapPin,
  Sparkle,
  Trash,
  UploadSimple,
  Warning,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { CivicMap } from "../components/CivicMap";
import { ErrorBanner } from "../components/LoadingState";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import { CIVIC_EASE } from "../utils/motion";

const STEPS = [
  { number: 1, title: "Issue details", subtitle: "Title, category, and AI triage" },
  { number: 2, title: "Location and duplicates", subtitle: "Pin coordinates and check nearby" },
  { number: 3, title: "Evidence and submit", subtitle: "Upload photos and confirm report" },
];

const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function ReportIssuePage() {
  const navigate = useNavigate();
  const toast = useToast();

  const [step, setStep] = useState(1);
  const [categories, setCategories] = useState([]);
  const [loadingCats, setLoadingCats] = useState(true);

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
  const [previews, setPreviews] = useState([]);
  const [aiResult, setAiResult] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [duplicateRadius, setDuplicateRadius] = useState(null);
  const [checkedDuplicatesOnce, setCheckedDuplicatesOnce] = useState(false);
  const [checkingDups, setCheckingDups] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [geoStatus, setGeoStatus] = useState("");

  useEffect(() => {
    metaApi
      .getCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats.length) {
          setForm((prev) =>
            prev.category ? prev : { ...prev, category: String(cats[0].id) }
          );
        }
      })
      .catch((err) =>
        setError(getApiErrorMessage(err, "Failed to load issue categories."))
      )
      .finally(() => setLoadingCats(false));
  }, []);

  useEffect(() => {
    const urls = files.map((file) => ({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
    }));
    setPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u.url));
    };
  }, [files]);

  const selectedCategory = useMemo(
    () => categories.find((c) => String(c.id) === String(form.category)),
    [categories, form.category]
  );

  const selectedPos = useMemo(() => {
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
    return [lat, lng];
  }, [form.latitude, form.longitude]);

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
        toast.info(`Coordinates updated to ${lat}, ${lng}.`, "Location pinned");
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
      toast.success(
        `Suggested ${res.suggested_category_name} (${res.analysis_source}).`,
        "Triage recommendation ready"
      );
    } catch (err) {
      const msg = getApiErrorMessage(err, "Classification suggestion failed.");
      setError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCheckDuplicates = async () => {
    if (!form.category || !form.latitude || !form.longitude) {
      setError("Select a category and valid coordinates before checking duplicates.");
      return;
    }
    setCheckingDups(true);
    setError("");
    try {
      const res = await complaintsApi.checkDuplicates({
        category: Number(form.category),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      setDuplicates(res.matches || []);
      setDuplicateRadius(res.radius_meters || 100);
      setCheckedDuplicatesOnce(true);
      if (res.matches?.length > 0) {
        toast.warning(
          `Found ${res.matches.length} nearby active report(s) within ${res.radius_meters}m.`,
          "Potential duplicates detected"
        );
      } else {
        toast.info(
          `No matching active issues within ${res.radius_meters || 100}m.`,
          "Clear to file new report"
        );
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, "Duplicate check failed.");
      setError(msg);
      toast.error(msg);
    } finally {
      setCheckingDups(false);
    }
  };

  const validateStep = (targetStep) => {
    setError("");
    if (targetStep === 1) {
      if (!form.title.trim()) {
        setError("Enter a concise issue title.");
        return false;
      }
      if (!form.description.trim()) {
        setError("Provide a detailed description of the issue.");
        return false;
      }
      if (!form.category) {
        setError("Select an issue category.");
        return false;
      }
    }
    if (targetStep === 2) {
      const lat = Number(form.latitude);
      const lng = Number(form.longitude);
      if (Number.isNaN(lat) || lat < -90 || lat > 90) {
        setError("Latitude must be between -90 and 90.");
        return false;
      }
      if (Number.isNaN(lng) || lng < -180 || lng > 180) {
        setError("Longitude must be between -180 and 180.");
        return false;
      }
      if (!form.address.trim()) {
        setError("Enter a street address or nearby landmark.");
        return false;
      }
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(3, s + 1));
  };

  const goBack = () => {
    setError("");
    setStep((s) => Math.max(1, s - 1));
  };

  const handleFilesSelected = (incomingList) => {
    const incoming = Array.from(incomingList || []);
    if (!incoming.length) return;
    const valid = [];
    for (const file of incoming) {
      const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        setError(`Unsupported format for ${file.name}. Use JPG, PNG, or WEBP.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`${file.name} exceeds the 5 MB limit.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length) {
      setError("");
      setFiles((prev) => [...prev, ...valid]);
    }
  };

  const removeFileAt = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2)) return;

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
      toast.success(
        `Complaint ${created.reference_id} scored ${created.priority_score}/100 (${created.effective_priority_level}).`,
        "Complaint submitted"
      );
      navigate(`/complaints/${created.id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to submit complaint.");
      setError(msg);
      toast.error(msg, "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Report a Civic Issue"
      subtitle="Guided 3 step submission with AI category triage, spatial duplicate checks, and evidence upload"
    >
      {/* Wizard Step Progress Bar */}
      <Card padding="md" className="mb-6">
        <div className="grid gap-3 md:grid-cols-3">
          {STEPS.map((item) => {
            const isActive = step === item.number;
            const isComplete = step > item.number;
            return (
              <button
                key={item.number}
                type="button"
                onClick={() => {
                  if (item.number < step) {
                    setError("");
                    setStep(item.number);
                  } else if (item.number === step + 1 && validateStep(step)) {
                    setStep(item.number);
                  }
                }}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition duration-hover ease-civic civic-focus ${
                  isActive
                    ? "border-civic-navy bg-civic-navy text-white shadow-card"
                    : isComplete
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-civic-subtle text-slate-600"
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono caption-3 ${
                    isActive
                      ? "bg-white text-civic-navy"
                      : isComplete
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-slate-700 border border-slate-200"
                  }`}
                >
                  {isComplete ? <Check className="h-4 w-4" weight="bold" /> : item.number}
                </div>
                <div className="min-w-0">
                  <p className="title-4 truncate">{item.title}</p>
                  <p
                    className={`caption-5 truncate ${
                      isActive ? "text-slate-200" : "text-slate-500"
                    }`}
                  >
                    {item.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="wizard-step-1"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.35, ease: CIVIC_EASE }}
            >
              <Card padding="lg" className="space-y-6">
                <div>
                  <h2 className="heading-6 text-slate-900">
                    1. Describe the civic issue
                  </h2>
                  <p className="caption-2 mt-1 text-slate-600">
                    Provide clear hazard details and optionally run AI triage to recommend
                    the best matching category and department.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="issue-title"
                      className="caption-3 block uppercase text-slate-600"
                    >
                      Issue title
                    </label>
                    <input
                      id="issue-title"
                      type="text"
                      required
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="Open manhole near City School crossing"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="issue-description"
                      className="caption-3 block uppercase text-slate-600"
                    >
                      Detailed description
                    </label>
                    <textarea
                      id="issue-description"
                      rows={4}
                      required
                      value={form.description}
                      onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                      }
                      placeholder="Describe severity, safety hazards, pedestrian exposure, and nearby landmarks..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  {/* Real AI / Rule Engine Triage */}
                  <div className="rounded-xl border border-slate-200 bg-civic-subtle p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="title-4 text-slate-900">
                          Automated category and triage assist
                        </p>
                        <p className="caption-5 mt-0.5 text-slate-600">
                          Calls Gemini API when configured, or deterministic rule engine
                          fallback.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={Sparkle}
                        loading={analyzing}
                        onClick={handleAiAnalyze}
                      >
                        {analyzing ? "Analyzing" : "Suggest category and department"}
                      </Button>
                    </div>

                    {aiResult && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: CIVIC_EASE }}
                        className="mt-4 rounded-xl border border-blue-200 bg-white p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="title-4 text-civic-navy">
                            Recommended: {aiResult.suggested_category_name} ({aiResult.suggested_department_name})
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {typeof aiResult.suggested_severity === "number" && (
                              <span className="rounded-lg border border-blue-200 bg-civic-sky px-2 py-1 font-mono caption-3 text-civic-blue">
                                Severity {aiResult.suggested_severity}/100
                              </span>
                            )}
                            {aiResult.confidence && (
                              <span className="rounded-lg border border-slate-200 bg-civic-subtle px-2 py-1 caption-3 text-slate-700">
                                Confidence: {aiResult.confidence}
                              </span>
                            )}
                            <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono caption-4 text-slate-600">
                              Source: {aiResult.analysis_source}
                            </span>
                          </div>
                        </div>
                        {aiResult.summary && (
                          <p className="body-6 text-slate-800">{aiResult.summary}</p>
                        )}
                        <p className="caption-2 text-slate-600">{aiResult.explanation}</p>
                        <p className="caption-5 text-slate-500">{aiResult.disclaimer}</p>
                      </motion.div>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="issue-category"
                        className="caption-3 block uppercase text-slate-600"
                      >
                        Issue category
                      </label>
                      <select
                        id="issue-category"
                        required
                        disabled={loadingCats}
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name} ({cat.department_name})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="issue-exposure"
                        className="caption-3 block uppercase text-slate-600"
                      >
                        Exposure zone type
                      </label>
                      <select
                        id="issue-exposure"
                        value={form.location_type}
                        onChange={(e) =>
                          setForm({ ...form, location_type: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                      >
                        <option value="RESIDENTIAL">Residential Area</option>
                        <option value="MAIN_ROAD">Main Road / Arterial Junction</option>
                        <option value="SCHOOL_HOSPITAL">Near School / Hospital</option>
                        <option value="COMMERCIAL">Commercial / Market Zone</option>
                        <option value="INDUSTRIAL">Industrial Zone</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-civic-subtle p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.near_sensitive_zone}
                      onChange={(e) =>
                        setForm({ ...form, near_sensitive_zone: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-civic-blue"
                    />
                    <span className="body-6 text-slate-700">
                      Located near a school, hospital, transit hub, or high footfall
                      crossing
                    </span>
                  </label>
                </div>

                <div className="flex justify-end">
                  <Button type="button" variant="primary" iconRight={ArrowRight} onClick={goNext}>
                    Continue to location
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="wizard-step-2"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.35, ease: CIVIC_EASE }}
              className="grid gap-6 lg:grid-cols-12"
            >
              <Card padding="lg" className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="heading-6 text-slate-900">
                      2. Pin location on map
                    </h2>
                    <p className="caption-2 mt-1 text-slate-600">
                      Click the map to place the marker or lock your browser GPS.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={Crosshair}
                    onClick={handleUseGPS}
                  >
                    Use my GPS
                  </Button>
                </div>

                {geoStatus && (
                  <p className="rounded-lg border border-blue-200 bg-civic-sky px-3 py-2 caption-4 text-civic-navy">
                    {geoStatus}
                  </p>
                )}

                <CivicMap
                  height="320px"
                  selectable
                  complaints={duplicates}
                  selectedPosition={selectedPos}
                  onSelectLocation={(lat, lng) =>
                    setForm((prev) => ({
                      ...prev,
                      latitude: String(lat),
                      longitude: String(lng),
                    }))
                  }
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="issue-lat"
                      className="caption-3 block uppercase text-slate-600"
                    >
                      Latitude
                    </label>
                    <input
                      id="issue-lat"
                      type="number"
                      step="0.000001"
                      required
                      value={form.latitude}
                      onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono caption-2 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="issue-lng"
                      className="caption-3 block uppercase text-slate-600"
                    >
                      Longitude
                    </label>
                    <input
                      id="issue-lng"
                      type="number"
                      step="0.000001"
                      required
                      value={form.longitude}
                      onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono caption-2 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="issue-address"
                    className="caption-3 block uppercase text-slate-600"
                  >
                    Street address or landmark
                  </label>
                  <input
                    id="issue-address"
                    type="text"
                    required
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="100 Feet Road, Near Metro Gate"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="issue-ward"
                    className="caption-3 block uppercase text-slate-600"
                  >
                    Municipal ward or zone
                  </label>
                  <input
                    id="issue-ward"
                    type="text"
                    value={form.ward}
                    onChange={(e) => setForm({ ...form, ward: e.target.value })}
                    placeholder="Ward 12, Indiranagar"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </Card>

              <Card padding="lg" className="flex flex-col justify-between space-y-4 lg:col-span-5">
                <div className="space-y-4">
                  <div>
                    <h3 className="title-2 text-slate-900">
                      Haversine duplicate guard
                    </h3>
                    <p className="caption-2 mt-1 text-slate-600">
                      Check active reports in the same category nearby before submitting.
                      Linking avoids duplicate queues and elevates urgency.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    icon={MapPin}
                    loading={checkingDups}
                    onClick={handleCheckDuplicates}
                    className="w-full"
                  >
                    {checkingDups
                      ? "Checking Haversine radius"
                      : "Check for nearby duplicates"}
                  </Button>

                  {checkedDuplicatesOnce && duplicates.length === 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 caption-4 text-emerald-900">
                      <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" weight="fill" />
                      <span>
                        No unresolved duplicates found within {duplicateRadius || 100}m for
                        this category.
                      </span>
                    </div>
                  )}

                  {duplicates.length > 0 && (
                    <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-3">
                      <div className="flex items-center gap-2 caption-3 text-orange-900">
                        <Warning className="h-4 w-4 shrink-0" weight="fill" />
                        <span>
                          {duplicates.length} nearby unresolved report(s) within{" "}
                          {duplicateRadius || 100}m
                        </span>
                      </div>

                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {duplicates.map((d) => {
                          const linked = form.duplicate_of === String(d.id);
                          return (
                            <div
                              key={d.id}
                              className="rounded-lg border border-orange-200 bg-white p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono caption-3 text-civic-navy">
                                  {d.reference_id} ({d.distance_meters}m)
                                </span>
                                <PriorityBadge level={d.priority_level} />
                              </div>
                              <p className="body-4 text-slate-900">{d.title}</p>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <StatusBadge status={d.status} />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      duplicate_of: linked ? "" : String(d.id),
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 button-xsm transition duration-hover ease-civic civic-focus ${
                                    linked
                                      ? "border-civic-navy bg-civic-navy text-white"
                                      : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                                  }`}
                                >
                                  <LinkSimple className="h-3.5 w-3.5" weight="bold" />
                                  <span>{linked ? "Linked duplicate" : "Link report"}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <Button type="button" variant="secondary" icon={ArrowLeft} onClick={goBack}>
                    Back
                  </Button>
                  <Button type="button" variant="primary" iconRight={ArrowRight} onClick={goNext}>
                    Continue to evidence
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="wizard-step-3"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.35, ease: CIVIC_EASE }}
              className="grid gap-6 lg:grid-cols-12"
            >
              <Card padding="lg" className="space-y-4 lg:col-span-7">
                <div>
                  <h2 className="heading-6 text-slate-900">
                    3. Supporting photographic evidence
                  </h2>
                  <p className="caption-2 mt-1 text-slate-600">
                    Upload clear JPG, PNG, or WEBP photos (up to 5 MB each) to help
                    municipal teams inspect the hazard.
                  </p>
                </div>

                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFilesSelected(e.dataTransfer.files);
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-civic-subtle px-6 py-10 text-center transition duration-hover ease-civic hover:border-civic-blue hover:bg-civic-sky"
                >
                  <div className="rounded-xl border border-slate-200 bg-white p-3 text-civic-blue shadow-card">
                    <UploadSimple className="h-6 w-6" weight="bold" />
                  </div>
                  <span className="title-4 mt-3 text-slate-900">
                    Click or drag images here to attach
                  </span>
                  <span className="caption-5 mt-1 text-slate-500">
                    Accepted formats: JPG, JPEG, PNG, WEBP (max 5 MB per image)
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                    className="hidden"
                  />
                </label>

                {previews.length > 0 && (
                  <div className="space-y-2">
                    <p className="caption-3 uppercase text-slate-600">
                      Attached evidence ({previews.length})
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {previews.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-card"
                        >
                          <img
                            src={item.url}
                            alt={`Evidence preview ${item.name}`}
                            className="h-28 w-full rounded-lg object-cover"
                          />
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="caption-4 truncate text-slate-800">{item.name}</p>
                              <p className="caption-5 font-mono text-slate-500">
                                {(item.size / 1024).toFixed(0)} KB
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFileAt(idx)}
                              aria-label={`Remove ${item.name}`}
                              className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 civic-focus"
                            >
                              <Trash className="h-4 w-4" weight="bold" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {previews.length === 0 && (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-civic-subtle p-3 caption-4 text-slate-600">
                    <Images className="h-4 w-4 shrink-0 text-slate-400" weight="bold" />
                    <span>
                      Photos are optional, though visual evidence speeds up department review.
                    </span>
                  </div>
                )}
              </Card>

              <Card padding="lg" className="flex flex-col justify-between space-y-6 lg:col-span-5">
                <div className="space-y-4">
                  <h3 className="title-2 text-slate-900">Submission review</h3>

                  <div className="space-y-3 rounded-xl border border-slate-200 bg-civic-subtle p-4 caption-2">
                    <div>
                      <span className="caption-3 uppercase text-slate-500 block">Title</span>
                      <span className="body-4 text-slate-900">{form.title}</span>
                    </div>
                    <div>
                      <span className="caption-3 uppercase text-slate-500 block">
                        Category and department
                      </span>
                      <span className="text-slate-800">
                        {selectedCategory
                          ? `${selectedCategory.name} (${selectedCategory.department_name})`
                          : "Selected"}
                      </span>
                    </div>
                    <div>
                      <span className="caption-3 uppercase text-slate-500 block">Location</span>
                      <span className="text-slate-800">
                        {form.address}
                        {form.ward ? `, ${form.ward}` : ""}
                      </span>
                      <span className="block font-mono caption-5 text-slate-500">
                        {form.latitude}, {form.longitude}
                      </span>
                    </div>
                    {form.duplicate_of && (
                      <div className="rounded-lg border border-orange-200 bg-white p-2 caption-4 text-orange-800">
                        Linked as duplicate of complaint #{form.duplicate_of}
                      </div>
                    )}
                    {aiResult && (
                      <div className="rounded-lg border border-blue-200 bg-white p-2 caption-4 text-civic-navy">
                        Triage source: {aiResult.analysis_source}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button type="button" variant="secondary" icon={ArrowLeft} onClick={goBack}>
                    Back
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submitting}
                    iconRight={ArrowRight}
                  >
                    {submitting ? "Submitting complaint" : "Submit civic complaint"}
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </AppLayout>
  );
}
