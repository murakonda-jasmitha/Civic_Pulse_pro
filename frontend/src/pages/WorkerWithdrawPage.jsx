import React, { useCallback, useEffect, useState } from "react";
import { Building2, Plus, Smartphone } from "lucide-react";
import { WorkerLayout } from "../components/WorkerLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function WorkerWithdrawPage() {
  const [wallet, setWallet] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [method, setMethod] = useState("UPI");
  const [amount, setAmount] = useState("");
  const [upiId, setUpiId] = useState("");
  const [bankAccountId, setBankAccountId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankForm, setBankForm] = useState({
    account_holder_name: "",
    account_number: "",
    ifsc_code: "",
    bank_name: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [wRes, profileRes, banksRes, wdrRes] = await Promise.all([
        financeApi.getMyWallet(),
        financeApi.getMyWorkerProfile(),
        financeApi.listBankAccounts(),
        financeApi.listWithdrawals({ page_size: 15 }),
      ]);
      setWallet(wRes.wallet);
      setUpiId((prev) => prev || profileRes.upi_id || "");
      setBankAccounts(banksRes);
      if (banksRes.length && !bankAccountId) {
        setBankAccountId(String(banksRes[0].id));
      }
      setWithdrawals(wdrRes.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load withdrawal screen."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmitWithdrawal = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const payload = {
        method,
        amount,
      };
      if (method === "UPI") {
        payload.upi_id = upiId.trim();
      } else {
        payload.bank_account_id = Number(bankAccountId);
      }
      const created = await financeApi.createWithdrawal(payload);
      setMsg(
        `Withdrawal request ${created.request_code} for ${formatINR(created.amount)} submitted and reserved.`
      );
      setAmount("");
      load();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not submit withdrawal request."));
    } finally {
      setBusy(false);
    }
  };

  const handleAddBank = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const added = await financeApi.addBankAccount(bankForm);
      setBankModalOpen(false);
      setBankForm({
        account_holder_name: "",
        account_number: "",
        ifsc_code: "",
        bank_name: "",
      });
      setBankAccountId(String(added.id));
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <WorkerLayout
      title="Withdraw Wallet Funds"
      subtitle="Transfer your available wallet balance via verified UPI ID or encrypted Bank Account details"
    >
      <ErrorBanner message={error} onRetry={load} />
      {msg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="rounded-lg bg-slate-50 p-4 border border-slate-200">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Available Balance
                </p>
                <p className="mt-1 text-2xl font-bold font-mono text-emerald-700">
                  {formatINR(wallet?.available_balance)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pending payout hold: {formatINR(wallet?.pending_withdrawal_balance)}
                </p>
              </div>

              <form onSubmit={handleSubmitWithdrawal} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Withdrawal Method
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMethod("UPI")}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                        method === "UPI"
                          ? "border-civic-blue bg-blue-50 text-civic-blue"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <Smartphone className="h-4 w-4" />
                      UPI Transfer
                    </button>
                    <button
                      type="button"
                      onClick={() => setMethod("BANK")}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                        method === "BANK"
                          ? "border-civic-blue bg-blue-50 text-civic-blue"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <Building2 className="h-4 w-4" />
                      Bank Account
                    </button>
                  </div>
                </div>

                {method === "UPI" ? (
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600">
                      UPI ID
                    </label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="e.g. name@okaxis"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold uppercase text-slate-600">
                        Select Bank Account
                      </label>
                      <button
                        type="button"
                        onClick={() => setBankModalOpen(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-civic-blue hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Bank Account
                      </button>
                    </div>
                    <select
                      required
                      value={bankAccountId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Select registered account...</option>
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bank_name} · {b.masked_account_number} ({b.ifsc_code}) {b.is_verified ? "✓ Verified" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Withdrawal Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {busy ? "Reserving & Submitting..." : "Submit Withdrawal Request"}
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Withdrawal Request History
                </h2>
              </div>
              {withdrawals.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">
                  No withdrawals submitted yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Request ID</th>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {withdrawals.map((w) => (
                        <tr key={w.id}>
                          <td className="px-4 py-3 font-mono font-semibold text-civic-navy">
                            {w.request_code}
                          </td>
                          <td className="px-4 py-3">
                            {w.method}
                            <span className="block text-[11px] text-slate-500">
                              {w.method === "UPI"
                                ? w.upi_id
                                : w.beneficiary_snapshot?.masked_account_number}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold">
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
                              <p className="mt-1 text-[11px] text-red-600">
                                {w.failure_reason}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatDateTime(w.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={bankModalOpen}
        title="Add Beneficiary Bank Account"
        onClose={() => setBankModalOpen(false)}
      >
        <form onSubmit={handleAddBank} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Account Holder Name"
            value={bankForm.account_holder_name}
            onChange={(e) =>
              setBankForm({ ...bankForm, account_holder_name: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Bank Account Number (9-18 digits)"
            value={bankForm.account_number}
            onChange={(e) =>
              setBankForm({ ...bankForm, account_number: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="IFSC Code (e.g. SBIN0001234)"
            value={bankForm.ifsc_code}
            onChange={(e) =>
              setBankForm({ ...bankForm, ifsc_code: e.target.value.toUpperCase() })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Bank Name (e.g. State Bank of India)"
            value={bankForm.bank_name}
            onChange={(e) => setBankForm({ ...bankForm, bank_name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="text-[11px] text-slate-500">
            Account numbers are encrypted at rest on the server. Never enter PINs, OTPs, or banking passwords.
          </p>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white"
          >
            Save Bank Account
          </button>
        </form>
      </Modal>
    </WorkerLayout>
  );
}
