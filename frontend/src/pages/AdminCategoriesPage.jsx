import React, { useCallback, useEffect, useState } from "react";
import {
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Button, Card, TableSkeleton } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { metaApi } from "../services/civicService";

export function AdminCategoriesPage() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    department: "",
    description: "",
    base_severity: 55,
    base_safety_risk: 50,
    keywords: "",
    is_active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cats, depts] = await Promise.all([
        metaApi.getCategories(),
        metaApi.getDepartments(),
      ]);
      setCategories(cats || []);
      setDepartments(depts || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load issue categories."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
    setSaving(true);
    try {
      const payload = {
        ...form,
        department: Number(form.department),
        base_severity: Number(form.base_severity),
        base_safety_risk: Number(form.base_safety_risk),
      };
      if (editing) {
        await metaApi.updateCategory(editing.id, payload);
        toast.success(`Updated category ${form.name}.`, "Category saved");
      } else {
        await metaApi.createCategory(payload);
        toast.success(`Created category ${form.name}.`, "Category created");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await metaApi.deleteCategory(deleteTarget.id);
      toast.success(`Deleted ${deleteTarget.name}.`, "Category removed");
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(
        getApiErrorMessage(
          err,
          "Cannot delete category while complaints reference it. Mark it inactive instead."
        ),
        "Delete blocked"
      );
    } finally {
      setDeleting(false);
    }
  };

  const filtered = categories.filter((c) => {
    if (deptFilter && String(c.department) !== deptFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.keywords || "").toLowerCase().includes(q) ||
      (c.department_name || "").toLowerCase().includes(q)
    );
  });

  return (
    <AppLayout
      title="Issue Categories and Routing"
      subtitle="Map complaint categories to departments, baseline severity scores, and local triage keywords"
    >
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 max-w-2xl">
            <div className="relative">
              <MagnifyingGlass
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                weight="bold"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search category or keywords..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            icon={Plus}
            onClick={() => openModal()}
          >
            Add category
          </Button>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} columns={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching issue categories"
          description="Create a category or clear active search filters."
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Assigned department</th>
                    <th className="px-4 py-3">Base severity</th>
                    <th className="px-4 py-3">Base safety risk</th>
                    <th className="px-4 py-3">Triage keywords</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="body-4 text-slate-900">{c.name}</p>
                        {c.description && (
                          <p className="caption-5 mt-0.5 text-slate-500">
                            {c.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 caption-4 text-slate-700">
                        {c.department_name}
                      </td>
                      <td className="px-4 py-3 font-mono caption-4 text-slate-900">
                        {c.base_severity}/100
                      </td>
                      <td className="px-4 py-3 font-mono caption-4 text-slate-900">
                        {c.base_safety_risk}/100
                      </td>
                      <td className="max-w-xs px-4 py-3 caption-5 text-slate-500">
                        {c.keywords || "None"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 caption-4 ${
                            c.is_active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-500"
                          }`}
                        >
                          {c.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openModal(c)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 button-xsm text-slate-700 hover:bg-slate-100 civic-focus"
                          >
                            <PencilSimple className="h-3.5 w-3.5" weight="bold" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.name}`}
                            className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100 civic-focus"
                          >
                            <Trash className="h-3.5 w-3.5" weight="bold" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 lg:hidden">
            {filtered.map((c) => (
              <Card key={c.id} padding="md" className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="title-4 text-slate-900">{c.name}</h3>
                    <p className="caption-5 text-civic-blue">{c.department_name}</p>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 caption-4 ${
                      c.is_active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-100 text-slate-500"
                    }`}
                  >
                    {c.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                {c.description && (
                  <p className="caption-2 text-slate-600">{c.description}</p>
                )}
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-civic-subtle p-2 text-center caption-5">
                  <div>
                    <span className="block text-slate-500">Severity base</span>
                    <strong className="font-mono text-slate-900">
                      {c.base_severity}/100
                    </strong>
                  </div>
                  <div>
                    <span className="block text-slate-500">Safety base</span>
                    <strong className="font-mono text-slate-900">
                      {c.base_safety_risk}/100
                    </strong>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    icon={PencilSimple}
                    onClick={() => openModal(c)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="xs"
                    icon={Trash}
                    onClick={() => setDeleteTarget(c)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit category: ${editing.name}` : "Create category"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Category name
            </label>
            <input
              type="text"
              required
              placeholder="Open Manholes"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>

          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Assigned department
            </label>
            <select
              required
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Description
            </label>
            <textarea
              rows={2}
              placeholder="Category scope and guidance"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Base severity (0 to 100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.base_severity}
                onChange={(e) =>
                  setForm({ ...form, base_severity: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono body-6"
              />
            </div>
            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Base safety risk (0 to 100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.base_safety_risk}
                onChange={(e) =>
                  setForm({ ...form, base_safety_risk: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono body-6"
              />
            </div>
          </div>

          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Triage keywords (comma separated)
            </label>
            <input
              type="text"
              placeholder="manhole, open, uncovered, pit"
              value={form.keywords}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>

          <label className="flex items-center gap-2 body-6 text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <span>Category active</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              Save category
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete issue category"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <p className="body-6 text-slate-700">
            Delete category{" "}
            <strong className="text-slate-900">{deleteTarget?.name}</strong>?
            Categories referenced by existing complaints are protected and should be
            marked inactive instead.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={deleting}
              onClick={handleDelete}
            >
              Delete category
            </Button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
