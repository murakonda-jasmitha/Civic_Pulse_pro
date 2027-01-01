import React, { useEffect, useState } from "react";
import { Camera, Info, ShieldCheck, UserCircle } from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner } from "../components/LoadingState";
import { Button, Card } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { authApi } from "../services/civicService";
import { formatDateTime, resolveMediaUrl } from "../utils/formatters";

export function ProfilePage() {
  const { user, updateUserState } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    ward: user?.ward || "",
    address: user?.address || "",
    designation: user?.designation || "",
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      let payload;
      if (avatarFile) {
        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => fd.append(k, v));
        fd.append("avatar", avatarFile);
        payload = fd;
      } else {
        payload = form;
      }
      const updated = await authApi.updateProfile(payload);
      updateUserState(updated);
      setAvatarFile(null);
      toast.success("Your profile details were updated.", "Profile saved");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to update profile.");
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const currentAvatarUrl = avatarPreview || resolveMediaUrl(user?.avatar);

  return (
    <AppLayout
      title="Account Profile"
      subtitle="Manage your contact details, municipal ward information, and profile avatar"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Identity Summary Card */}
        <Card padding="lg" className="space-y-4 lg:col-span-4">
          <div className="flex items-center gap-4">
            {currentAvatarUrl ? (
              <img
                src={currentAvatarUrl}
                alt={user?.full_name || user?.username}
                className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-civic-subtle text-civic-navy">
                <UserCircle className="h-9 w-9" weight="duotone" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="title-2 truncate text-slate-900">
                {user?.full_name || user?.username}
              </h2>
              <p className="caption-5 font-mono text-slate-500">
                {user?.username}
              </p>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-blue-200 bg-civic-sky px-2 py-0.5 caption-3 text-civic-blue">
                <ShieldCheck className="h-3.5 w-3.5" weight="fill" />
                <span>{user?.role}</span>
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-civic-subtle p-4 caption-4">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Department</span>
              <span className="text-slate-900">
                {user?.department_name || "Citizen"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Ward</span>
              <span className="text-slate-900">{user?.ward || "Not set"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Member since</span>
              <span className="text-slate-900">
                {formatDateTime(user?.created_at)}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 caption-5 text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" weight="fill" />
            <span>
              Self service password change is not exposed by the current backend API.
              Contact a Super Administrator to reset credentials.
            </span>
          </div>
        </Card>

        {/* Editable Profile Form */}
        <Card padding="lg" className="lg:col-span-8">
          <h3 className="title-2 text-slate-900">Edit account information</h3>
          <p className="caption-2 mt-1 text-slate-600">
            Updates save directly to your CivicPulse account via PATCH /api/auth/profile/.
          </p>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="caption-3 block uppercase text-slate-600">
                First name
              </label>
              <input
                type="text"
                value={form.first_name}
                onChange={(e) =>
                  setForm({ ...form, first_name: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Last name
              </label>
              <input
                type="text"
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Email
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Phone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Ward or locality
              </label>
              <input
                type="text"
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div>
              <label className="caption-3 block uppercase text-slate-600">
                Designation
              </label>
              <input
                type="text"
                value={form.designation}
                onChange={(e) =>
                  setForm({ ...form, designation: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="caption-3 block uppercase text-slate-600">
                Address
              </label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="caption-3 block uppercase text-slate-600">
                Profile avatar (optional)
              </label>
              <label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-civic-subtle px-3 py-2 button-xsm text-slate-700 hover:bg-slate-100">
                <Camera className="h-4 w-4" weight="bold" />
                <span>
                  {avatarFile ? avatarFile.name : "Choose image file (JPG, PNG, WEBP)"}
                </span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="pt-2 sm:col-span-2">
              <Button type="submit" variant="primary" size="md" loading={saving}>
                {saving ? "Saving changes" : "Save profile"}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppLayout>
  );
}
