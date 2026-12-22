import React, { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { WorkerLayout } from "../components/WorkerLayout";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function WorkerWithdrawalHistoryPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (statusFilter) params.status = statusFilter;
      const res = await financeApi.listWithdrawals(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load withdrawal history."));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <WorkerLayout
      title="My Withdrawal History"
      subtitle="Track payout approvals, provider processing, completed transfers, and automatic refunds"
    >
      <div className="mb-4 flex justify-between items-center">
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Withdrawal Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="PROCESSING">Processing</option>
          <option value="SUCCESSFUL">Successful</option>
          <option value="FAILED">Failed</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No withdrawal history"
          description="Submit a UPI or Bank withdrawal from Withdraw Money to track payout progress here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Request ID</th>
                  <th className="px-4 py-3">Method &amp; Beneficiary</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Payout Ref</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Requested At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-civic-navy">
                      {w.request_code}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{w.method}</span>
                      <span className="block text-[11px] text-slate-500">
                        {w.method === "UPI"
                          ? w.upi_id
                          : `${w.beneficiary_snapshot?.masked_account_number || ""} (${w.beneficiary_snapshot?.ifsc_code || ""})`}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {formatINR(w.amount)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {w.payout_reference_id || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                          FINANCE_STATUS_META[w.status] || ""
                        }`}
                      >
                        {w.status}
                      </span>
                      {w.failure_reason && (
                        <p className="mt-1 text-[11px] text-red-600">{w.failure_reason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(w.created_at)}</td>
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
    </WorkerLayout>
  );
}
