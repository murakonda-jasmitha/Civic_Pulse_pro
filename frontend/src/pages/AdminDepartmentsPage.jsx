import React, { useCallback, useEffect, useState } from "react";
import {
  Buildings,
  EnvelopeSimple,
  Eye,
  MagnifyingGlass,
  PencilSimple,
  Phone,
  Plus,
  Trash,
  Users,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Button, Card, CardGridSkeleton } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { metaApi } from "../services/civicService";

export function AdminDepartmentsPage() {
  const toast = useToast();
  const [departments, setDepartments] = useState([]);
  const [authorities, setAuthorities] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailDept, setDetailDept] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    contact_email: "",
    contact_phone: "",
    is_active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [deptRes, authRes] = await Promise.all([
        metaApi.getDepartments(),
        metaApi.getAuthorities().catch(() => []),
      ]);
      setDepartments(deptRes || []);
      setAuthorities(authRes || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load departments."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
    setSaving(true);
    try {
      if (editing) {
        await metaApi.updateDepartment(editing.id, form);
        toast.success(`Updated ${form.name}.`, "Department saved");
      } else {
        await metaApi.createDepartment(form);
        toast.success(`Created ${form.name}.`, "Department created");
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
      await metaApi.deleteDepartment(deleteTarget.id);
      toast.success(`Deleted ${deleteTarget.name}.`, "Department removed");
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(
        getApiErrorMessage(
          err,
          "Cannot delete department while categories or complaints reference it."
        ),
        "Delete blocked"
      );
    } finally {
      setDeleting(false);
    }
  };

  const filtered = departments.filter((d) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      d.name.toLowerCase().includes(q) ||
      d.code.toLowerCase().includes(q) ||
      (d.description || "").toLowerCase().includes(q)
    );
  });

  const deptOfficers = (deptId) =>
    authorities.filter((a) => a.department === deptId);

  return (
    <AppLayout
      title="Municipal Departments"
      subtitle="Manage civic operational units, contact points, and assigned department officers"
    >
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlass
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              weight="bold"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search department name or code..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            icon={Plus}
            onClick={() => openModal()}
          >
            Add department
          </Button>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching departments"
          description="Create a municipal department or adjust your search filter."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((d) => {
            const officers = deptOfficers(d.id);
            return (
              <Card
                key={d.id}
                padding="lg"
                className="flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-lg border border-slate-200 bg-civic-subtle px-2 py-1 font-mono caption-3 text-civic-navy">
                      {d.code}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 caption-4 ${
                        d.is_active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-slate-100 text-slate-500"
                      }`}
                    >
                      {d.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <h3 className="title-2 mt-3 text-slate-900">{d.name}</h3>
                  <p className="caption-2 mt-1 text-slate-600">
                    {d.description || "No description provided."}
                  </p>

                  <div className="mt-4 space-y-1 caption-5 text-slate-500">
                    {d.contact_email && (
                      <p className="flex items-center gap-2">
                        <EnvelopeSimple className="h-3.5 w-3.5 shrink-0" weight="bold" />
                        <span className="truncate">{d.contact_email}</span>
                      </p>
                    )}
                    {d.contact_phone && (
                      <p className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0" weight="bold" />
                        <span>{d.contact_phone}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-civic-subtle p-2 text-center">
                    <div>
                      <span className="caption-5 block text-slate-500">Categories</span>
                      <span className="body-4 font-mono text-slate-900">
                        {d.categories_count}
                      </span>
                    </div>
                    <div>
                      <span className="caption-5 block text-slate-500">Officers</span>
                      <span className="body-4 font-mono text-civic-blue">
                        {officers.length || d.authorities_count}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      icon={Eye}
                      onClick={() => setDetailDept(d)}
                    >
                      Details
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        icon={PencilSimple}
                        onClick={() => openModal(d)}
                      >
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(d)}
                        aria-label={`Delete ${d.name}`}
                        className="rounded-lg border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100 civic-focus"
                      >
                        <Trash className="h-3.5 w-3.5" weight="bold" />
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Department Details Modal */}
      <Modal
        open={Boolean(detailDept)}
        title={detailDept ? `${detailDept.name} (${detailDept.code})` : "Department"}
        onClose={() => setDetailDept(null)}
      >
        {detailDept && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-civic-subtle p-4 space-y-2 caption-2">
              <div className="flex items-center gap-2 text-civic-navy">
                <Buildings className="h-4 w-4" weight="bold" />
                <span className="title-4">Operational profile</span>
              </div>
              <p className="text-slate-700">
                {detailDept.description || "No description set."}
              </p>
              <div className="grid gap-2 pt-2 sm:grid-cols-2 caption-4 text-slate-600">
                <span>Email: {detailDept.contact_email || "Not configured"}</span>
                <span>Phone: {detailDept.contact_phone || "Not configured"}</span>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 caption-3 uppercase text-slate-600">
                <Users className="h-4 w-4" weight="bold" />
                <span>Assigned municipal authorities</span>
              </div>
              {deptOfficers(detailDept.id).length === 0 ? (
                <p className="caption-2 mt-2 text-slate-500">
                  No active officers currently assigned to this department.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {deptOfficers(detailDept.id).map((officer) => (
                    <div
                      key={officer.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div>
                        <p className="body-4 text-slate-900">{officer.full_name}</p>
                        <p className="caption-5 text-slate-500">
                          {officer.designation || "Municipal Officer"} | {officer.email}
                        </p>
                      </div>
                      <span className="font-mono caption-4 text-civic-blue">
                        {officer.username}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit department: ${editing.code}` : "Create department"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Department name
            </label>
            <input
              type="text"
              required
              placeholder="Roads and Bridges"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Department code
            </label>
            <input
              type="text"
              required
              placeholder="ROADS"
              value={form.code}
              onChange={(e) =>
                setForm({ ...form, code: e.target.value.toUpperCase() })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono body-6"
            />
          </div>
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Description
            </label>
            <textarea
              rows={2}
              placeholder="Scope of infrastructure responsibilities"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Contact email
              </label>
              <input
                type="email"
                placeholder="dept@civicpulse.gov.in"
                value={form.contact_email}
                onChange={(e) =>
                  setForm({ ...form, contact_email: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>
            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Contact phone
              </label>
              <input
                type="text"
                placeholder="+91 80 2222 1100"
                value={form.contact_phone}
                onChange={(e) =>
                  setForm({ ...form, contact_phone: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 body-6 text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <span>Department active</span>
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
              Save department
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete department"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <p className="body-6 text-slate-700">
            Delete department{" "}
            <strong className="text-slate-900">{deleteTarget?.name}</strong>?
            Departments with linked categories or complaints are protected and should
            be marked inactive instead.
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
              Delete department
            </Button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
