import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { getApiErrorMessage } from "../services/api";
import { metaApi } from "../services/civicService";

export function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "",
    department: "",
    description: "",
    base_severity: 55,
    base_safety_risk: 50,
    keywords: "",
    is_active: true,
  });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [cats, depts] = await Promise.all([
        metaApi.getCategories(),
        metaApi.getDepartments(),
      ]);
      setCategories(cats);
      setDepartments(depts);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openModal = (cat = null) => {
    setEditing(cat);
    setForm(
      cat
        ? {
            name: cat.name,
            department: String(cat.department),
            description: cat.description || "",
            base_severity: cat.base_severity,
            base_safety_risk: cat.base_safety_risk,
            keywords: cat.keywords || "",
            is_active: cat.is_active,
          }
        : {
            name: "",
            department: departments[0]?.id ? String(departments[0].id) : "",
            description: "",
            base_severity: 55,
            base_safety_risk: 50,
            keywords: "",
            is_active: true,
          }
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const payload = {
        ...form,
        department: Number(form.department),
        base_severity: Number(form.base_severity),
        base_safety_risk: Number(form.base_safety_risk),
      };
      if (editing) {
        await metaApi.updateCategory(editing.id, payload);
      } else {
        await metaApi.createCategory(payload);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="Issue Category & Routing Configuration"
      subtitle="Map civic problem categories to responsible departments and baseline priority weights"
    >
      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Category
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Assigned Department</th>
                  <th className="px-4 py-3">Base Severity</th>
                  <th className="px-4 py-3">Base Safety Risk</th>
                  <th className="px-4 py-3">Keywords</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.department_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{c.base_severity}/100</td>
                    <td className="px-4 py-3 font-mono text-xs">{c.base_safety_risk}/100</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{c.keywords}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openModal(c)}
                        className="rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? "Edit Category" : "Create Category"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Category Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            required
            value={form.department}
            onChange={(e) => setForm({ ...form, department: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Base Severity (0-100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.base_severity}
                onChange={(e) => setForm({ ...form, base_severity: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Base Safety Risk (0-100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.base_safety_risk}
                onChange={(e) => setForm({ ...form, base_safety_risk: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <input
            type="text"
            placeholder="Comma-separated triage keywords"
            value={form.keywords}
            onChange={(e) => setForm({ ...form, keywords: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white"
          >
            Save Category
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
