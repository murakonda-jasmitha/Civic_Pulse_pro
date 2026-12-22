import React, { useCallback, useEffect, useState } from "react";
import { HeartHandshake } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function AdminDonationsPage() {
  const [departments, setDepartments] = useState([]);
  const [donationsData, setDonationsData] = useState(null);
  const [page, setPage] = useState(1);
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (deptFilter) params.department = deptFilter;
      if (statusFilter) params.status = statusFilter;
      const [depts, dons] = await Promise.all([
        financeApi.listDepartmentFunds(),
        financeApi.listDonations(params),
      ]);
      setDepartments(depts);
      setDonationsData(dons);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load donations."));
    } finally {
      setLoading(false);
    }
  }, [page, deptFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleOpenReceipt = async (id) => {
    try {
      const res = await financeApi.getDonationReceipt(id);
      setReceipt(res);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="Department Donations Registry"
      subtitle="Audit verified donor contributions and isolated department fund balances"
    >
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <select
          value={deptFilter}
          onChange={(e) => {
            setPage(1);
            setDeptFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.code})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="SUCCESS">Verified Success</option>
          <option value="INITIATED">Initiated</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : !donationsData?.results?.length ? (
        <EmptyState
          title="No donations recorded"
          description="Verified donations will appear here once donors contribute via the Donation Portal."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tx ID</th>
                  <th className="px-4 py-3">Donor</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {donationsData.results.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                      {d.transaction_id}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900">{d.donor_name}</p>
                      <p className="text-slate-500">{d.donor_email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {d.department_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-emerald-700">
                      {formatINR(d.amount)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {d.gateway_provider}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          FINANCE_STATUS_META[d.status] || ""
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(d.verified_at || d.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {d.status === "SUCCESS" && (
                        <button
                          type="button"
                          onClick={() => handleOpenReceipt(d.id)}
                          className="text-xs font-semibold text-civic-blue hover:underline"
                        >
                          View Receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={donationsData.current_page}
            totalPages={donationsData.total_pages}
            totalCount={donationsData.count}
            onPageChange={setPage}
          />
        </div>
      )}

      <Modal
        open={Boolean(receipt)}
        title="Donation Receipt"
        onClose={() => setReceipt(null)}
      >
        {receipt && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-emerald-800">
              <HeartHandshake className="h-4 w-4" />
              <span className="font-semibold">Receipt #{receipt.receipt_number}</span>
            </div>
            <p><strong>Transaction ID:</strong> {receipt.transaction_id}</p>
            <p><strong>Department:</strong> {receipt.department_name}</p>
            <p><strong>Donor:</strong> {receipt.donor_name} ({receipt.donor_email})</p>
            <p><strong>Amount:</strong> {formatINR(receipt.amount)}</p>
            <p><strong>Gateway Payment ID:</strong> {receipt.gateway_payment_id}</p>
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
