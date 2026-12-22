import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { getApiErrorMessage } from "../services/api";
import { metaApi } from "../services/civicService";

export function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    contact_email: "",
    contact_phone: "",
    is_active: true,
  });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await metaApi.getDepartments();
      setDepartments(data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openModal = (dept = null) => {
    setEditing(dept);
    setForm(
      dept
        ? {
            name: dept.name,
            code: dept.code,
            description: dept.description || "",
            contact_email: dept.contact_email || "",
            contact_phone: dept.contact_phone || "",
            is_active: dept.is_active,
          }
        : {
            name: "",
            code: "",
            description: "",
            contact_email: "",
            contact_phone: "",
            is_active: true,
          }
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    try {
      if (editing) {
        await metaApi.updateDepartment(editing.id, form);
      } else {
        await metaApi.createDepartment(form);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="Municipal Departments"
      subtitle="Manage municipal operational units and contact points"
    >
      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Department
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => (
            <div
              key={d.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-civic-navy">
                    {d.code}
                  </span>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">
                    {d.name}
                  </h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    d.is_active
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {d.is_active ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">{d.description}</p>
              <p className="mt-3 text-xs text-slate-500">
                {d.categories_count} categories · {d.authorities_count} officers
              </p>
              <button
                type="button"
                onClick={() => openModal(d)}
                className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit Department
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? "Edit Department" : "Create Department"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Department Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Code (e.g. ROADS)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            placeholder="Contact Email"
            value={form.contact_email}
            onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Department Active
          </label>
          <button
            type="submit"
            className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white"
          >
            Save Department
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
