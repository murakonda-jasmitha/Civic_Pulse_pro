import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Coins, ShieldCheck } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { formatDateTime, formatINR } from "../utils/formatters";

export function AdminWalletCreditsPage() {
  const [departments, setDepartments] = useState([]);
  const [deptId, setDeptId] = useState("");
  const [deptWorkers, setDeptWorkers] = useState([]);
  const [workerId, setWorkerId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");

  const [txData, setTxData] = useState(null);
  const [txPage, setTxPage] = useState(1);
  const [txDeptFilter, setTxDeptFilter] = useState("");
  const [txWorkerFilter, setTxWorkerFilter] = useState("");
  const [txFilterWorkers, setTxFilterWorkers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadDepartments = useCallback(async () => {
    try {
      const res = await financeApi.listDepartmentFunds();
      setDepartments(res);
      setDeptId((prev) => prev || (res.length ? String(res[0].id) : ""));
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    if (!deptId) {
      setDeptWorkers([]);
      setWorkerId("");
      return;
    }
    financeApi
      .listDepartmentWorkers(deptId, { page_size: 100, is_active: "true" })
      .then((res) => {
        const list = res.results || [];
        setDeptWorkers(list);
        setWorkerId(list.length ? String(list[0].id) : "");
      })
      .catch(() => {
        setDeptWorkers([]);
        setWorkerId("");
      });
  }, [deptId]);

  useEffect(() => {
    if (!txDeptFilter) {
      setTxFilterWorkers([]);
      setTxWorkerFilter("");
      return;
    }
    financeApi
      .listDepartmentWorkers(txDeptFilter, { page_size: 100 })
      .then((res) => setTxFilterWorkers(res.results || []))
      .catch(() => setTxFilterWorkers([]));
  }, [txDeptFilter]);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page: txPage };
      if (txDeptFilter) params.department = txDeptFilter;
      if (txWorkerFilter) params.worker = txWorkerFilter;
      const res = await financeApi.listAdminWalletTransactions(params);
      setTxData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load wallet transactions."));
    } finally {
      setLoading(false);
    }
  }, [txPage, txDeptFilter, txWorkerFilter]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const selectedDept = departments.find((d) => String(d.id) === String(deptId));
  const selectedWorker = deptWorkers.find((w) => String(w.id) === String(workerId));

  const handleOpenConfirm = (e) => {
    e.preventDefault();
    setError("");
    if (!selectedDept || !selectedWorker) {
      setError("Select both a department and an active worker belonging to that department.");
      return;
    }
    const amt = Number(amount);
    if (!amt || amt < 1) {
      setError("Credit amount must be at least ₹1.00.");
      return;
    }
    if (amt > Number(selectedDept.available_balance || 0)) {
      setError(
        `Insufficient ${selectedDept.name} fund (${formatINR(selectedDept.available_balance)} available).`
      );
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmCredit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await financeApi.manualWalletCredit({
        department: Number(deptId),
        worker: Number(workerId),
        amount,
        reason,
        description,
      });
      setConfirmOpen(false);
      setConfirmationResult(res);
      setAmount("");
      setReason("");
      setDescription("");
      await Promise.all([loadDepartments(), loadTransactions()]);
      const refreshedWorkers = await financeApi.listDepartmentWorkers(deptId, {
        page_size: 100,
        is_active: "true",
      });
      setDeptWorkers(refreshedWorkers.results || []);
    } catch (err) {
      setConfirmOpen(false);
      setError(getApiErrorMessage(err, "Manual credit failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout
      title="Wallet Management — Add Money to Worker Wallet"
      subtitle="Credit individual worker wallets strictly from verified department funds with full immutable ledger tracking"
    >
      <ErrorBanner message={error} onRetry={loadTransactions} />

      {confirmationResult && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">
              Manual Credit Confirmed — {confirmationResult.transaction_id}
            </p>
            <p className="mt-0.5 text-xs">
              Credited <strong>{formatINR(confirmationResult.amount)}</strong> to{" "}
              <strong>
                {confirmationResult.worker_name} ({confirmationResult.worker_code})
              </strong>{" "}
              from <strong>{confirmationResult.department_name}</strong>. New Worker Balance:{" "}
              <strong>{formatINR(confirmationResult.wallet_balance_after)}</strong> · Remaining Dept Fund:{" "}
              <strong>{formatINR(confirmationResult.department_balance_after)}</strong>.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Manual Credit Form */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <Coins className="h-5 w-5 text-civic-blue" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Manual Worker Wallet Credit
                </h2>
                <p className="text-xs text-slate-500">
                  Debits the selected department fund — never creates unbacked money
                </p>
              </div>
            </div>

            <form onSubmit={handleOpenConfirm} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Select Department
                </label>
                <select
                  required
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code}) — Avail: {formatINR(d.available_balance)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedDept && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-xs flex justify-between">
                  <span className="text-slate-600">Department Available Fund:</span>
                  <span className="font-mono font-bold text-civic-navy">
                    {formatINR(selectedDept.available_balance)}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Select Worker (Department-Filtered)
                </label>
                <select
                  required
                  value={workerId}
                  onChange={(e) => setWorkerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">
                    {deptWorkers.length
                      ? "Select active worker..."
                      : "No active workers in this department"}
                  </option>
                  {deptWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.worker_code} — {w.full_name} ({formatINR(w.wallet_balance)})
                    </option>
                  ))}
                </select>
              </div>

              {selectedWorker && (
                <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-slate-500">Worker ID</p>
                    <p className="font-mono font-semibold text-civic-navy">
                      {selectedWorker.worker_code}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-500">Worker Name</p>
                    <p className="font-semibold text-slate-900">{selectedWorker.full_name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-500">Wallet Balance</p>
                    <p className="font-mono font-bold text-emerald-700">
                      {formatINR(selectedWorker.wallet_balance)}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Credit Amount (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 1500.00"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Credit Reason
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Emergency repair allowance"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Transaction Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional detailed ledger note..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !selectedWorker}
                className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Submit Credit
              </button>
            </form>
          </div>
        </div>

        {/* Global Wallet Transaction History */}
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Wallet Transaction History
              </h2>
              <div className="flex flex-wrap gap-2">
                <select
                  value={txDeptFilter}
                  onChange={(e) => {
                    setTxPage(1);
                    setTxDeptFilter(e.target.value);
                    setTxWorkerFilter("");
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={txWorkerFilter}
                  onChange={(e) => {
                    setTxPage(1);
                    setTxWorkerFilter(e.target.value);
                  }}
                  disabled={!txDeptFilter}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                >
                  <option value="">All Workers</option>
                  {txFilterWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.worker_code} — {w.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner />
            ) : !txData?.results?.length ? (
              <EmptyState
                title="No wallet transactions found"
                description="Credits and withdrawals across worker wallets will appear here."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Tx ID</th>
                        <th className="px-3 py-2.5">Worker</th>
                        <th className="px-3 py-2.5">Type / Source</th>
                        <th className="px-3 py-2.5">Credit</th>
                        <th className="px-3 py-2.5">Debit</th>
                        <th className="px-3 py-2.5">Status / By</th>
                        <th className="px-3 py-2.5">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {txData.results.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono font-semibold text-civic-navy">
                            {t.reference_id}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">{t.worker_name}</p>
                            <p className="text-[11px] text-slate-500">
                              {t.worker_code} · {t.department_name}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-800">{t.transaction_type}</p>
                            <p className="text-[10px] text-slate-500">{t.transaction_source}</p>
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold text-emerald-700">
                            {Number(t.credit_amount) > 0 ? `+${formatINR(t.credit_amount)}` : "—"}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold text-orange-700">
                            {Number(t.debit_amount) > 0 ? `-${formatINR(t.debit_amount)}` : "—"}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {t.status}
                            </span>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {t.performed_by_name || "System"}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-slate-500">
                            {formatDateTime(t.created_at)}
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
                  onPageChange={setTxPage}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog */}
      <Modal
        open={confirmOpen}
        title="Confirm Department-Funded Wallet Credit"
        onClose={() => setConfirmOpen(false)}
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              This action atomically debits <strong>{selectedDept?.name}</strong> available funds and credits{" "}
              <strong>{selectedWorker?.full_name}</strong>&apos;s wallet.
            </span>
          </div>
          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Funding Department</span>
              <span className="font-semibold">{selectedDept?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Recipient Worker</span>
              <span className="font-semibold">
                {selectedWorker?.full_name} ({selectedWorker?.worker_code})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Credit Amount</span>
              <span className="font-mono font-bold text-emerald-700">{formatINR(amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Reason</span>
              <span>{reason}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmCredit}
              className="flex-1 rounded-lg bg-civic-navy px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {busy ? "Processing..." : "Confirm & Credit Wallet"}
            </button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
