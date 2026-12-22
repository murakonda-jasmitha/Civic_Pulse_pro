import React, { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { WorkerLayout } from "../components/WorkerLayout";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { formatDateTime, formatINR } from "../utils/formatters";

export function WorkerTransactionsPage() {
  const [txData, setTxData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await financeApi.getMyWalletTransactions({ page });
      setTxData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load transaction history."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <WorkerLayout
      title="Wallet Transaction History"
      subtitle="Immutable ledger of every wallet credit, withdrawal hold, completed payout, and refund"
    >
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : !txData?.results?.length ? (
        <EmptyState
          title="No wallet transactions yet"
          description="Your distribution credits and withdrawal activity will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Credited</th>
                  <th className="px-4 py-3">Debited</th>
                  <th className="px-4 py-3">Balance After</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {txData.results.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-civic-navy">
                      {t.reference_id}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(t.created_at)}</td>
                    <td className="px-4 py-3 font-medium">{t.transaction_type}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-700">
                      {Number(t.credit_amount) > 0 ? `+${formatINR(t.credit_amount)}` : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-orange-700">
                      {Number(t.debit_amount) > 0 ? `-${formatINR(t.debit_amount)}` : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono">{formatINR(t.balance_after)}</td>
                    <td className="px-4 py-3 text-slate-600">{t.description}</td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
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
    </WorkerLayout>
  );
}
