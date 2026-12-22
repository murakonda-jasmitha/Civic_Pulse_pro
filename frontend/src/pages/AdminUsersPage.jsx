import React, { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { getApiErrorMessage } from "../services/api";
import { adminUsersApi, metaApi } from "../services/civicService";

export function AdminUsersPage() {
  const [data, setData] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    role: "AUTHORITY",
    department: "",
    designation: "",
    ward: "",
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
      if (roleFilter) params.role = roleFilter;
      const res = await adminUsersApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load users."));
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter]);

  useEffect(() => {
    load();
  }, [load]);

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
      ward: "",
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
      ward: u.ward || "",
      password: "",
      is_active: u.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const payload = { ...form };
      payload.department = payload.department ? Number(payload.department) : null;
      if (!payload.password) delete payload.password;

      if (editingUser) {
        await adminUsersApi.update(editingUser.id, payload);
      } else {
        await adminUsersApi.create(payload);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="User & Authority Management"
      subtitle="Create municipal authority accounts, assign departments, and manage citizen access"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Roles</option>
          <option value="CITIZEN">Citizens</option>
          <option value="AUTHORITY">Municipal Authorities</option>
          <option value="ADMIN">Super Administrators</option>
        </select>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <UserPlus className="h-4 w-4" />
          Add Authority / User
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
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Ward</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.results || []).map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {u.username} · {u.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-civic-blue">
                      {u.role}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.department_name || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.ward || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          u.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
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
          <Pagination
            page={data?.current_page}
            totalPages={data?.total_pages}
            totalCount={data?.count}
            onPageChange={setPage}
          />
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editingUser ? `Edit User: ${editingUser.username}` : "Create User Account"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="First Name"
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Last Name"
              value={form.last_name}
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="CITIZEN">Citizen</option>
              <option value="AUTHORITY">Municipal Authority</option>
              <option value="ADMIN">Super Admin</option>
            </select>
            <select
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">No Department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            placeholder="Designation (e.g. Executive Engineer)"
            value={form.designation}
            onChange={(e) => setForm({ ...form, designation: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <input
            type="password"
            required={!editingUser}
            minLength={8}
            placeholder={
              editingUser
                ? "New password (leave blank to keep existing)"
                : "Password (min 8 chars)"
            }
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Account Active
          </label>

          <button
            type="submit"
            className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            {editingUser ? "Save Changes" : "Create Account"}
          </button>
        </form>
      </Modal>
    </AppLayout>
  );
}
