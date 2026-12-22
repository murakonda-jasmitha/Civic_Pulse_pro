import React, { useCallback, useEffect, useState } from "react";
import { WorkerLayout } from "../components/WorkerLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { StatCard } from "../components/StatCard";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { formatDateTime, formatINR } from "../utils/formatters";

export function WorkerWalletPage() {
  const [wallet, setWallet] = useState(null);
  const [txData, setTxData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [wRes, txRes] = await Promise.all([
        financeApi.getMyWallet(),
        financeApi.getMyWalletTransactions({ page }),
      ]);
      setWallet(wRes.wallet);
      setTxData(txRes);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load wallet ledger."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <WorkerLayout
      title="My Digital Wallet & Immutable Ledger"
      subtitle="Complete audit trail of department distribution credits, withdrawal holds, payouts, and refunds"
    >
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Available Balance" value={formatINR(wallet?.available_balance)} tone="green" />
            <StatCard title="Pending Withdrawal" value={formatINR(wallet?.pending_withdrawal_balance)} tone="orange" />
            <StatCard title="Total Received" value={formatINR(wallet?.total_received)} tone="blue" />
            <StatCard title="Total Withdrawn" value={formatINR(wallet?.total_withdrawn)} tone="navy" />
          </div>

          {!txData?.results?.length ? (
            <EmptyState
              title="No ledger entries yet"
              description="Distribution credits and withdrawal activity will be recorded here."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Balance After</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {txData.results.map((t) => {
                      const isCredit =
                        t.transaction_type.includes("CREDIT") ||
                        t.transaction_type.includes("REFUND");
                      return (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                            {t.reference_id}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium">{t.transaction_type}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{t.description}</td>
                          <td
                            className={`px-4 py-3 font-mono text-xs font-bold ${
                              isCredit ? "text-emerald-700" : "text-orange-700"
                            }`}
                          >
                            {isCredit ? "+" : "-"}
                            {formatINR(t.amount)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">
                            {formatINR(t.balance_after)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDateTime(t.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={txData.current_page}
                totalPages={txData.total_pages}
                totalCount={txData.count}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}
    </WorkerLayout>
  );
}
