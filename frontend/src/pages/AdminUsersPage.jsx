import React, { useCallback, useEffect, useState } from "react";
import {
  Eye,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  UserPlus,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { Button, Card, TableSkeleton } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { adminUsersApi, metaApi } from "../services/civicService";
import { formatDateTime } from "../utils/formatters";

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    search: "",
    role: "",
    department: "",
    is_active: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [detailUser, setDetailUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    role: "AUTHORITY",
    department: "",
    designation: "",
    phone: "",
    ward: "",
    address: "",
    password: "",
    is_active: true,
  });

  useEffect(() => {
    metaApi.getDepartments().then(setDepartments).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.role) params.role = filters.role;
      if (filters.department) params.department = filters.department;
      if (filters.is_active) params.is_active = filters.is_active;

      const res = await adminUsersApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load users."));
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    load();
  }, [load]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = () => {
    setEditingUser(null);
    setForm({
      username: "",
      email: "",
      first_name: "",
      last_name: "",
      role: "AUTHORITY",
      department: departments[0]?.id ? String(departments[0].id) : "",
      designation: "",
      phone: "",
      ward: "",
      address: "",
      password: "",
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setForm({
      username: u.username,
      email: u.email,
      first_name: u.first_name || "",
      last_name: u.last_name || "",
      role: u.role,
      department: u.department ? String(u.department) : "",
      designation: u.designation || "",
      phone: u.phone || "",
      ward: u.ward || "",
      address: u.address || "",
      password: "",
      is_active: u.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.role === "AUTHORITY" && !form.department) {
      toast.error("Municipal Authority users must be assigned to a department.");
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form };
      payload.department = payload.department ? Number(payload.department) : null;
      if (!payload.password) delete payload.password;

      if (editingUser) {
        await adminUsersApi.update(editingUser.id, payload);
        toast.success(`Updated account ${form.username}.`, "User updated");
      } else {
        await adminUsersApi.create(payload);
        toast.success(`Created account ${form.username}.`, "User created");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u) => {
    try {
      await adminUsersApi.update(u.id, { is_active: !u.is_active });
      toast.success(
        `${u.username} is now ${!u.is_active ? "active" : "inactive"}.`,
        "Account status updated"
      );
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminUsersApi.delete(deleteTarget.id);
      toast.success(`Removed account ${deleteTarget.username}.`, "User deleted");
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to delete user account."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Users and Authority Accounts"
      subtitle="Search accounts, manage roles, assign municipal departments, and audit account status"
    >
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <MagnifyingGlass
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                weight="bold"
              />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
                placeholder="Search name, email, ward..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              aria-label="Filter by role"
              value={filters.role}
              onChange={(e) => updateFilter("role", e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              <option value="">All roles</option>
              <option value="CITIZEN">Citizens</option>
              <option value="AUTHORITY">Municipal Authorities</option>
              <option value="ADMIN">Super Administrators</option>
            </select>

            <select
              aria-label="Filter by department"
              value={filters.department}
              onChange={(e) => updateFilter("department", e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={filters.is_active}
              onChange={(e) => updateFilter("is_active", e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              <option value="">All statuses</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </select>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            icon={UserPlus}
            onClick={openCreate}
            className="shrink-0"
          >
            Add user or officer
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
      ) : !data?.results?.length ? (
        <EmptyState
          title="No matching users"
          description="Try clearing search filters or add a new municipal authority account."
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Ward</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.results.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="body-4 text-slate-900">{u.full_name}</p>
                          <p className="caption-5 font-mono text-slate-500">
                            {u.username} | {u.email}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-lg border border-blue-200 bg-civic-sky px-2 py-1 caption-3 text-civic-blue">
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 caption-4 text-slate-600">
                          {u.department_name || "None"}
                        </td>
                        <td className="px-4 py-3 caption-4 text-slate-600">
                          {u.ward || "Unspecified"}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleToggleActive(u)}
                            title={
                              isSelf
                                ? "Cannot deactivate current session user"
                                : "Toggle account active state"
                            }
                            className={`rounded-full border px-3 py-1 caption-3 transition duration-hover ease-civic ${
                              u.is_active
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-red-200 bg-red-50 text-red-700"
                            } disabled:opacity-70`}
                          >
                            {u.is_active ? "Active" : "Inactive"}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailUser(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 button-xsm text-slate-700 hover:bg-slate-100 civic-focus"
                            >
                              <Eye className="h-3.5 w-3.5" weight="bold" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 button-xsm text-slate-700 hover:bg-slate-100 civic-focus"
                            >
                              <PencilSimple className="h-3.5 w-3.5" weight="bold" />
                              <span>Edit</span>
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                aria-label={`Delete ${u.username}`}
                                className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100 civic-focus"
                              >
                                <Trash className="h-3.5 w-3.5" weight="bold" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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

          {/* Mobile Cards */}
          <div className="space-y-3 lg:hidden">
            {data.results.map((u) => {
              const isSelf = currentUser?.id === u.id;
              return (
                <Card key={u.id} padding="md" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="title-4 text-slate-900">{u.full_name}</p>
                      <p className="caption-5 font-mono text-slate-500">
                        {u.username} | {u.email}
                      </p>
                    </div>
                    <span className="rounded-lg border border-blue-200 bg-civic-sky px-2 py-1 caption-3 text-civic-blue">
                      {u.role}
                    </span>
                  </div>
                  <p className="caption-5 text-slate-600">
                    Department: {u.department_name || "None"} | Ward:{" "}
                    {u.ward || "Unspecified"}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 caption-3 ${
                        u.is_active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-red-200 bg-red-50 text-red-700"
                      }`}
                    >
                      {u.is_active ? "Active" : "Inactive"}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        icon={Eye}
                        onClick={() => setDetailUser(u)}
                      >
                        View
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        icon={PencilSimple}
                        onClick={() => openEdit(u)}
                      >
                        Edit
                      </Button>
                      {!isSelf && (
                        <Button
                          type="button"
                          variant="danger"
                          size="xs"
                          icon={Trash}
                          onClick={() => setDeleteTarget(u)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
              <Pagination
                page={data.current_page}
                totalPages={data.total_pages}
                totalCount={data.count}
                onPageChange={setPage}
              />
            </div>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      <Modal
        open={Boolean(detailUser)}
        title={detailUser ? `Account: ${detailUser.full_name}` : "User details"}
        onClose={() => setDetailUser(null)}
      >
        {detailUser && (
          <div className="space-y-3 caption-2">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-civic-subtle p-4 sm:grid-cols-2">
              <div>
                <span className="caption-3 block uppercase text-slate-500">Username</span>
                <span className="font-mono text-slate-900">{detailUser.username}</span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">Role</span>
                <span className="text-civic-blue">{detailUser.role}</span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">Email</span>
                <span className="text-slate-900">{detailUser.email}</span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">Phone</span>
                <span className="text-slate-900">{detailUser.phone || "Not set"}</span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">
                  Department
                </span>
                <span className="text-slate-900">
                  {detailUser.department_name || "None"}
                </span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">
                  Designation
                </span>
                <span className="text-slate-900">
                  {detailUser.designation || "Not set"}
                </span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">Ward</span>
                <span className="text-slate-900">{detailUser.ward || "Not set"}</span>
              </div>
              <div>
                <span className="caption-3 block uppercase text-slate-500">Created</span>
                <span className="text-slate-900">
                  {formatDateTime(detailUser.created_at)}
                </span>
              </div>
            </div>
            {detailUser.address && (
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <span className="caption-3 block uppercase text-slate-500">Address</span>
                <p className="mt-1 text-slate-700">{detailUser.address}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={
          editingUser
            ? `Edit user: ${editingUser.username}`
            : "Create user account"
        }
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
            <input
              type="text"
              placeholder="First name"
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
            <input
              type="text"
              placeholder="Last name"
              value={form.last_name}
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
            >
              <option value="CITIZEN">Citizen</option>
              <option value="AUTHORITY">Municipal Authority</option>
              <option value="ADMIN">Super Admin</option>
            </select>
            <select
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
            >
              <option value="">No department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
            <input
              type="text"
              placeholder="Ward"
              value={form.ward}
              onChange={(e) => setForm({ ...form, ward: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 body-6"
            />
          </div>

          <input
            type="text"
            placeholder="Designation (e.g. Executive Engineer)"
            value={form.designation}
            onChange={(e) => setForm({ ...form, designation: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
          />

          <input
            type="text"
            placeholder="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
          />

          <input
            type="password"
            required={!editingUser}
            minLength={8}
            placeholder={
              editingUser
                ? "New password (leave blank to keep existing)"
                : "Password (minimum 8 characters)"
            }
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
          />

          <label className="flex items-center gap-2 body-6 text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <span>Account active</span>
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
              {editingUser ? "Save changes" : "Create account"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Confirm account deletion"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <p className="body-6 text-slate-700">
            Remove user account{" "}
            <strong className="font-mono text-slate-900">
              {deleteTarget?.username}
            </strong>
            ? Consider deactivating instead if you need to preserve historical audit links.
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
              Delete user
            </Button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
