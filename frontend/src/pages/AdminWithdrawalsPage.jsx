import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Send, XCircle } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function AdminWithdrawalsPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (statusFilter) params.status = statusFilter;
      const res = await financeApi.listWithdrawals(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load withdrawal requests."));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (fn, text) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await fn();
      setMsg(text);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout
      title="Worker Payout & Withdrawal Management"
      subtitle="Approve worker UPI/Bank withdrawal requests, dispatch provider payouts, and settle verified confirmations"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="PROCESSING">Processing</option>
          <option value="SUCCESSFUL">Successful</option>
          <option value="FAILED">Failed</option>
          <option value="REJECTED">Rejected</option>
          <option value="REVERSED">Reversed</option>
        </select>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      {msg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No withdrawal requests"
          description="Worker payout requests will appear here when submitted."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Request ID</th>
                  <th className="px-4 py-3">Worker</th>
                  <th className="px-4 py-3">Method &amp; Beneficiary</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Requested</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((w) => {
                  const snap = w.beneficiary_snapshot || {};
                  return (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                        {w.request_code}
                        {w.payout_reference_id && (
                          <span className="block text-[10px] text-slate-400">
                            Ref: {w.payout_reference_id}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-900">{w.worker_name}</p>
                        <p className="text-slate-500">
                          {w.worker_code} · {w.department_name}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <span className="font-semibold">{w.method}</span>
                        {w.method === "UPI" ? (
                          <p className="font-mono">{snap.upi_id || w.upi_id}</p>
                        ) : (
                          <p className="font-mono">
                            {snap.masked_account_number} · {snap.ifsc_code} ({snap.bank_name})
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                        {formatINR(w.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            FINANCE_STATUS_META[w.status] || ""
                          }`}
                        >
                          {w.status}
                        </span>
                        {w.failure_reason && (
                          <p className="mt-1 text-[11px] text-red-600">{w.failure_reason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(w.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {w.status === "PENDING" && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () => financeApi.approveWithdrawal(w.id),
                                    `Dispatched payout for ${w.request_code}.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded bg-civic-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                              >
                                <Send className="h-3 w-3" />
                                Dispatch Payout
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  const reason = window.prompt(
                                    "Rejection reason:",
                                    "Beneficiary details mismatch"
                                  );
                                  if (!reason) return;
                                  handleAction(
                                    () => financeApi.rejectWithdrawal(w.id, { reason }),
                                    `Rejected ${w.request_code} and refunded balance.`
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                              >
                                <XCircle className="h-3 w-3" />
                                Reject
                              </button>
                            </>
                          )}
                          {w.status === "PROCESSING" && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () =>
                                      financeApi.confirmSandboxPayout(w.id, {
                                        outcome: "SUCCESSFUL",
                                      }),
                                    `Confirmed payout settlement for ${w.request_code}.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Settle Success
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () =>
                                      financeApi.confirmSandboxPayout(w.id, {
                                        outcome: "FAILED",
                                        failure_reason: "Simulated bank gateway timeout",
                                      }),
                                    `Marked ${w.request_code} FAILED and refunded worker balance.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                              >
                                Simulate Fail &amp; Refund
                              </button>
                            </>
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
      )}
    </AppLayout>
  );
}
