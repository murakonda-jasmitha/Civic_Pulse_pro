import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Eye,
  FileSpreadsheet,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { formatDateTime, formatINR } from "../utils/formatters";

export function AdminWorkersPage() {
  const { user } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [employmentFilter, setEmploymentFilter] = useState("");
  const [loadingDepts, setLoadingDepts] = useState(true);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewingWorker, setViewingWorker] = useState(null);
  const [form, setForm] = useState({
    department: "",
    full_name: "",
    mobile_number: "",
    email: "",
    designation: "",
    address: "",
    joining_date: new Date().toISOString().slice(0, 10),
    upi_id: "",
    bank_account_holder_name: "",
    bank_account_number: "",
    ifsc_code: "",
    bank_name: "",
    employment_status: "ACTIVE",
    is_active: true,
    password: "",
  });

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkResult, setBulkResult] = useState(null);
  const [setupInfo, setSetupInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoadingDepts(true);
    try {
      const depts = await financeApi.listDepartmentFunds();
      const visibleDepts =
        user?.role === "AUTHORITY" && user?.department
          ? depts.filter((d) => d.id === user.department)
          : depts;
      setDepartments(visibleDepts);
      setSelectedDeptId((prev) => {
        if (prev && visibleDepts.some((d) => String(d.id) === String(prev))) {
          return prev;
        }
        return visibleDepts.length ? String(visibleDepts[0].id) : "";
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load departments."));
    } finally {
      setLoadingDepts(false);
    }
  }, [user?.role, user?.department]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const loadWorkers = useCallback(async () => {
    if (!selectedDeptId) return;
    setLoadingWorkers(true);
    setError("");
    try {
      const params = { page };
      if (search.trim()) params.search = search.trim();
      if (activeFilter !== "") params.is_active = activeFilter;
      if (employmentFilter) params.employment_status = employmentFilter;
      const res = await financeApi.listDepartmentWorkers(selectedDeptId, params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load department workers."));
    } finally {
      setLoadingWorkers(false);
    }
  }, [selectedDeptId, page, search, activeFilter, employmentFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const selectedDept = departments.find((d) => String(d.id) === String(selectedDeptId));

  const handleSelectDept = (deptId) => {
    setSelectedDeptId(String(deptId));
    setPage(1);
    setSearch("");
    setActiveFilter("");
    setEmploymentFilter("");
    setSuccessMsg("");
  };

  const resetWorkerForm = () => {
    setForm({
      department: selectedDeptId,
      full_name: "",
      mobile_number: "",
      email: "",
      designation: "",
      address: "",
      joining_date: new Date().toISOString().slice(0, 10),
      upi_id: "",
      bank_account_holder_name: "",
      bank_account_number: "",
      ifsc_code: "",
      bank_name: "",
      employment_status: "ACTIVE",
      is_active: true,
      password: "",
    });
  };

  const openCreate = () => {
    setEditing(null);
    resetWorkerForm();
    setModalOpen(true);
  };

  const openEdit = (w) => {
    setEditing(w);
    setForm({
      department: String(w.department),
      full_name: w.full_name,
      mobile_number: w.mobile_number,
      email: w.email,
      designation: w.designation,
      address: w.address || "",
      joining_date: w.joining_date || new Date().toISOString().slice(0, 10),
      upi_id: w.upi_id || "",
      bank_account_holder_name: w.bank_accounts?.[0]?.account_holder_name || w.full_name,
      bank_account_number: "",
      ifsc_code: "",
      bank_name: "",
      employment_status: w.employment_status,
      is_active: w.is_active,
      password: "",
    });
    setModalOpen(true);
  };

  const handleSaveWorker = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSuccessMsg("");
    setSetupInfo(null);
    try {
      const payload = {
        ...form,
        department: Number(form.department || selectedDeptId),
        is_active: form.employment_status === "ACTIVE",
      };
      if (!payload.password) delete payload.password;
      if (!payload.bank_account_number) {
        delete payload.bank_account_number;
        delete payload.ifsc_code;
        delete payload.bank_name;
        delete payload.bank_account_holder_name;
      }

      if (editing) {
        await financeApi.updateWorker(editing.id, payload);
        setSuccessMsg(`Updated worker ${editing.worker_code}.`);
      } else {
        const created = await financeApi.createDepartmentWorker(selectedDeptId, payload);
        setSuccessMsg(
          `Registered ${created.full_name} (${created.worker_code}) under ${selectedDept?.name} with auto-created wallet.`
        );
        if (created.account_setup_token) {
          setSetupInfo({
            worker_code: created.worker_code,
            email: created.email,
            token: created.account_setup_token,
          });
        }
      }
      setModalOpen(false);
      await Promise.all([loadWorkers(), loadDepartments()]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (w) => {
    setError("");
    try {
      await financeApi.toggleWorkerStatus(w.id);
      await Promise.all([loadWorkers(), loadDepartments()]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (w) => {
    if (!window.confirm(`Delete worker ${w.full_name} (${w.worker_code})?`)) return;
    setError("");
    try {
      await financeApi.deleteWorker(w.id);
      await Promise.all([loadWorkers(), loadDepartments()]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleBulkPreview = async (e) => {
    e.preventDefault();
    if (!bulkFile || !selectedDeptId) return;
    setBusy(true);
    setError("");
    setBulkPreview(null);
    setBulkResult(null);
    try {
      const fd = new FormData();
      fd.append("file", bulkFile);
      fd.append("department_id", selectedDeptId);
      const res = await financeApi.bulkPreviewWorkers(fd);
      setBulkPreview(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Preview validation failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkUpload = async () => {
    if (!bulkFile || !selectedDeptId) return;
    setBusy(true);
    setError("");
    setBulkResult(null);
    try {
      const fd = new FormData();
      fd.append("file", bulkFile);
      fd.append("department_id", selectedDeptId);
      const res = await financeApi.bulkUploadWorkers(fd);
      setBulkResult(res);
      setBulkPreview(null);
      await Promise.all([loadWorkers(), loadDepartments()]);
    } catch (err) {
      setError(getApiErrorMessage(err, "Bulk upload failed."));
    } finally {
      setBusy(false);
    }
  };

  const downloadCsvTemplate = () => {
    const code = selectedDept?.code || "ROADS";
    const csv =
      "full_name,email,mobile_number,department_code,designation,upi_id,bank_account_number,ifsc_code,bank_name\n" +
      `Kiran Rao,kiran.rao.${code.toLowerCase()}@civicpulse.in,9845099001,${code},Field Supervisor,kiran@okaxis,123456789012,SBIN0001234,State Bank of India\n`;
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `workers_${code.toLowerCase()}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppLayout
      title="Department-Wise Worker Management"
      subtitle="Select a department to view, search, register, or import workers assigned exclusively to that department"
    >
      <ErrorBanner message={error} onRetry={loadWorkers} />
      {successMsg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <p>{successMsg}</p>
          {setupInfo && (
            <p className="mt-1 text-xs">
              Worker Password Setup Link:{" "}
              <code className="rounded bg-white px-1.5 py-0.5 border border-emerald-200">
                /worker/setup-password?token={setupInfo.token}
              </code>{" "}
              (Login ID: <strong>{setupInfo.worker_code}</strong> or <strong>{setupInfo.email}</strong>)
            </p>
          )}
        </div>
      )}

      {/* 1. Department Selector Cards */}
      {loadingDepts ? (
        <LoadingSpinner label="Loading departments..." />
      ) : (
        <div className="mb-6">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Municipal Departments ({departments.length})
            </h2>
            <span className="text-xs text-slate-500">
              Select a department to manage its dedicated worker roster
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {departments.map((d) => {
              const isSelected = String(d.id) === String(selectedDeptId);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDept(d.id)}
                  className={`rounded-xl border p-3.5 text-left transition shadow-sm ${
                    isSelected
                      ? "border-civic-blue bg-civic-navy text-white ring-2 ring-blue-200"
                      : "border-slate-200 bg-white text-slate-900 hover:border-civic-blue"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        isSelected
                          ? "bg-white/15 text-white"
                          : "bg-slate-100 text-civic-navy"
                      }`}
                    >
                      {d.code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        isSelected ? "text-blue-100" : "text-civic-blue"
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      {d.assigned_workers_count ?? 0}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-semibold">
                    {d.name}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      isSelected ? "text-slate-200" : "text-slate-500"
                    }`}
                  >
                    {d.active_workers_count ?? 0} active · {formatINR(d.available_balance)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Selected Department Roster Header & Filters */}
      {selectedDept && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-blue-50 p-2.5 text-civic-blue">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {selectedDept.name} ({selectedDept.code}) — Worker Roster
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {data?.count ?? 0} worker(s) strictly assigned to{" "}
                  <strong>{selectedDept.name}</strong> ({selectedDept.active_workers_count ?? 0} active eligible for distribution)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setBulkPreview(null);
                  setBulkResult(null);
                  setBulkFile(null);
                  setBulkOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Bulk Import to {selectedDept.code}
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-civic-navy px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <UserPlus className="h-4 w-4" />
                Add Worker to {selectedDept.code}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder={`Search within ${selectedDept.name}...`}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={activeFilter}
              onChange={(e) => {
                setPage(1);
                setActiveFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Activation States</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
            <select
              value={employmentFilter}
              onChange={(e) => {
                setPage(1);
                setEmploymentFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Employment Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>

          {loadingWorkers ? (
            <LoadingSpinner label={`Loading ${selectedDept.name} workers...`} />
          ) : !data?.results?.length ? (
            <EmptyState
              title={`No workers in ${selectedDept.name}`}
              description="Click 'Add Worker' above to register a worker directly under this department, or clear search filters."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Worker ID</th>
                      <th className="px-4 py-3">Name &amp; Contact</th>
                      <th className="px-4 py-3">Designation</th>
                      <th className="px-4 py-3">Payout Details</th>
                      <th className="px-4 py-3">Wallet</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.results.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                          {w.worker_code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{w.full_name}</p>
                          <p className="text-xs text-slate-500">
                            {w.email} · {w.mobile_number}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">{w.designation}</p>
                          <p className="text-[11px] text-slate-400">Joined {w.joining_date}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {w.upi_id && <p>UPI: {w.upi_id}</p>}
                          {w.bank_accounts?.[0]?.masked_account_number && (
                            <p className="font-mono">
                              {w.bank_accounts[0].masked_account_number} ({w.bank_accounts[0].ifsc_code})
                            </p>
                          )}
                          {!w.upi_id && !w.bank_accounts?.length && "Not configured"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-700">
                          {formatINR(w.wallet_balance)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              w.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {w.is_active ? w.employment_status : "INACTIVE"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingWorker(w)}
                              title="View Worker Details"
                              className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(w)}
                              className="rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggle(w)}
                              title="Activate / Deactivate"
                              className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                            >
                              {w.is_active ? (
                                <ToggleRight className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <ToggleLeft className="h-4 w-4 text-slate-400" />
                              )}
                            </button>
                            {user?.role === "ADMIN" && (
                              <button
                                type="button"
                                onClick={() => handleDelete(w)}
                                title="Delete Worker"
                                className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={data.current_page}
                totalPages={data.total_pages}
                totalCount={data.count}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}

      {/* View Worker Modal */}
      <Modal
        open={Boolean(viewingWorker)}
        title={viewingWorker ? `Worker Profile — ${viewingWorker.worker_code}` : ""}
        onClose={() => setViewingWorker(null)}
      >
        {viewingWorker && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 border border-slate-200">
              <div>
                <p className="text-slate-500">Full Name</p>
                <p className="font-semibold text-slate-900">{viewingWorker.full_name}</p>
              </div>
              <div>
                <p className="text-slate-500">Department</p>
                <p className="font-semibold text-civic-navy">
                  {viewingWorker.department_name} ({viewingWorker.department_code})
                </p>
              </div>
              <div>
                <p className="text-slate-500">Email</p>
                <p className="text-slate-800">{viewingWorker.email}</p>
              </div>
              <div>
                <p className="text-slate-500">Mobile</p>
                <p className="text-slate-800">{viewingWorker.mobile_number}</p>
              </div>
              <div>
                <p className="text-slate-500">Designation</p>
                <p className="text-slate-800">{viewingWorker.designation}</p>
              </div>
              <div>
                <p className="text-slate-500">Employment Status</p>
                <p className="font-semibold text-slate-900">
                  {viewingWorker.is_active ? viewingWorker.employment_status : "INACTIVE"}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Wallet Balance</p>
                <p className="font-mono font-bold text-emerald-700">
                  {formatINR(viewingWorker.wallet_balance)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">UPI ID</p>
                <p className="font-mono text-slate-800">{viewingWorker.upi_id || "—"}</p>
              </div>
            </div>
            {viewingWorker.address && (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">Address</p>
                <p className="mt-0.5 text-slate-800">{viewingWorker.address}</p>
              </div>
            )}
            {viewingWorker.bank_accounts?.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">Registered Bank Accounts (Encrypted)</p>
                {viewingWorker.bank_accounts.map((b) => (
                  <p key={b.id} className="mt-1 font-mono text-slate-600">
                    {b.bank_name} · {b.masked_account_number} · {b.ifsc_code}
                  </p>
                ))}
              </div>
            )}
            <p className="text-[11px] text-slate-400">
              Registered: {formatDateTime(viewingWorker.created_at)}
            </p>
          </div>
        )}
      </Modal>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={
          editing
            ? `Edit Worker: ${editing.worker_code}`
            : `Add Worker to ${selectedDept?.name || "Department"}`
        }
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveWorker} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Worker ID</label>
            <input
              type="text"
              disabled
              value={editing ? editing.worker_code : `Auto-generated (${selectedDept?.code || "WRK"}-XXXXXX)`}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-xs text-slate-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Department {editing ? "" : "(Locked to Selected Department)"}
            </label>
            <select
              required
              disabled={!editing || user?.role !== "ADMIN"}
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Full Name</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Email Address</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Mobile Number</label>
            <input
              type="text"
              required
              value={form.mobile_number}
              onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Designation</label>
            <input
              type="text"
              required
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Joining Date</label>
            <input
              type="date"
              required
              value={form.joining_date}
              onChange={(e) => setForm({ ...form, joining_date: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Employment Status</label>
            <select
              value={form.employment_status}
              onChange={(e) => setForm({ ...form, employment_status: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">UPI ID (Optional)</label>
            <input
              type="text"
              placeholder="name@bank"
              value={form.upi_id}
              onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Bank Account Holder Name
            </label>
            <input
              type="text"
              placeholder="As per bank passbook"
              value={form.bank_account_holder_name}
              onChange={(e) => setForm({ ...form, bank_account_holder_name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Bank Account Number (Encrypted)
            </label>
            <input
              type="text"
              placeholder={editing ? "Leave blank to keep existing" : "9-18 digits"}
              value={form.bank_account_number}
              onChange={(e) => setForm({ ...form, bank_account_number: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">IFSC Code</label>
            <input
              type="text"
              placeholder="SBIN0001234"
              value={form.ifsc_code}
              onChange={(e) => setForm({ ...form, ifsc_code: e.target.value.toUpperCase() })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Bank Name</label>
            <input
              type="text"
              value={form.bank_name}
              onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {!editing && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600">
                Initial Password (defaults to Worker@2026; worker can also set via setup link)
              </label>
              <input
                type="password"
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          <div className="sm:col-span-2 flex flex-wrap gap-2 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {busy ? "Saving..." : "Save Worker"}
            </button>
            {!editing && (
              <button
                type="button"
                onClick={resetWorkerForm}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset Form
              </button>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Upload Modal with Preview & Validation */}
      <Modal
        open={bulkOpen}
        title={`Bulk Import Workers into ${selectedDept?.name || "Department"}`}
        onClose={() => setBulkOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 text-sm">
          <p className="text-xs text-slate-600">
            Upload a <code>.csv</code> or <code>.xlsx</code> file. Records are validated for duplicate Worker IDs, emails, and mobile numbers before importing into{" "}
            <strong>{selectedDept?.name} ({selectedDept?.code})</strong>.
          </p>
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="text-xs font-semibold text-civic-blue hover:underline"
          >
            Download {selectedDept?.code} Sample CSV Template →
          </button>

          <form onSubmit={handleBulkPreview} className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              required
              accept=".csv,.xlsx"
              onChange={(e) => {
                setBulkFile(e.target.files?.[0] || null);
                setBulkPreview(null);
                setBulkResult(null);
              }}
              className="flex-1 rounded-lg border border-slate-300 p-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy || !bulkFile}
              className="rounded-lg border border-civic-blue bg-blue-50 px-4 py-2 text-xs font-semibold text-civic-blue hover:bg-blue-100"
            >
              {busy ? "Validating..." : "Preview & Validate"}
            </button>
          </form>

          {bulkPreview && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  Preview: {bulkPreview.total_rows} row(s) —{" "}
                  <span className="text-emerald-700">{bulkPreview.valid_count} valid</span> ·{" "}
                  <span className="text-red-700">{bulkPreview.invalid_count} invalid</span>
                </p>
                {bulkPreview.valid_count > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBulkUpload}
                    className="rounded-lg bg-civic-navy px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {busy ? "Importing to TiDB..." : `Import ${bulkPreview.valid_count} Valid Record(s)`}
                  </button>
                )}
              </div>

              {bulkPreview.valid_rows?.length > 0 && (
                <div className="max-h-44 overflow-y-auto rounded border border-slate-200 bg-white">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-2.5 py-1.5">Row</th>
                        <th className="px-2.5 py-1.5">Worker ID</th>
                        <th className="px-2.5 py-1.5">Name</th>
                        <th className="px-2.5 py-1.5">Email</th>
                        <th className="px-2.5 py-1.5">Mobile</th>
                        <th className="px-2.5 py-1.5">Designation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bulkPreview.valid_rows.map((r) => (
                        <tr key={r.row}>
                          <td className="px-2.5 py-1.5">{r.row}</td>
                          <td className="px-2.5 py-1.5 font-mono">{r.worker_code}</td>
                          <td className="px-2.5 py-1.5 font-medium">{r.full_name}</td>
                          <td className="px-2.5 py-1.5">{r.email}</td>
                          <td className="px-2.5 py-1.5">{r.mobile_number}</td>
                          <td className="px-2.5 py-1.5">{r.designation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {bulkPreview.invalid_rows?.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded border border-red-200 bg-red-50 p-2.5 text-red-800 space-y-1">
                  <p className="font-semibold">Validation Errors (will be skipped):</p>
                  {bulkPreview.invalid_rows.map((r) => (
                    <p key={r.row}>
                      • Row {r.row} ({r.full_name || r.email || "Unknown"}): {r.error}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {bulkResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-1">
              <p className="font-semibold text-emerald-800">
                Imported into TiDB: {bulkResult.created_count} · Skipped: {bulkResult.skipped_count}
              </p>
              {bulkResult.errors?.length > 0 && (
                <ul className="max-h-32 overflow-y-auto text-red-700 space-y-0.5">
                  {bulkResult.errors.map((errMsg, i) => (
                    <li key={i}>• {errMsg}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Modal>
    </AppLayout>
  );
}
