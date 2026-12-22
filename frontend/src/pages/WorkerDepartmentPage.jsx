import React, { useEffect, useState } from "react";
import { Building2, Mail, Phone, Users } from "lucide-react";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { WorkerLayout } from "../components/WorkerLayout";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";

export function WorkerDepartmentPage() {
  const [dept, setDept] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    financeApi
      .getMyWorkerDepartment()
      .then(setDept)
      .catch((err) => setError(getApiErrorMessage(err, "Failed to load department info.")))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkerLayout
      title="My Assigned Department"
      subtitle="Read-only overview of your municipal department and operational role"
    >
      <ErrorBanner message={error} />
      {loading || !dept ? (
        <LoadingSpinner />
      ) : (
        <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-emerald-50 p-3 text-emerald-700">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-civic-navy">
                  {dept.code}
                </span>
                <h2 className="mt-1 text-xl font-bold text-slate-900">{dept.name}</h2>
              </div>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-600">{dept.description}</p>

          <div className="grid gap-3 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-2 border border-slate-200">
            <div>
              <p className="text-slate-500">Your Designation</p>
              <p className="mt-0.5 font-semibold text-slate-900">{dept.worker_designation}</p>
            </div>
            <div>
              <p className="text-slate-500">Joining Date</p>
              <p className="mt-0.5 font-semibold text-slate-900">{dept.joining_date}</p>
            </div>
            <div className="flex items-center gap-1.5 text-slate-700">
              <Users className="h-4 w-4 text-civic-blue" />
              <span>{dept.active_workers_count} active eligible worker(s)</span>
            </div>
            {dept.contact_email && (
              <div className="flex items-center gap-1.5 text-slate-700">
                <Mail className="h-4 w-4 text-civic-blue" />
                <span>{dept.contact_email}</span>
              </div>
            )}
            {dept.contact_phone && (
              <div className="flex items-center gap-1.5 text-slate-700">
                <Phone className="h-4 w-4 text-civic-blue" />
                <span>{dept.contact_phone}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </WorkerLayout>
  );
}
