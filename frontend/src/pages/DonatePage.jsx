import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, HeartHandshake, Printer, ShieldCheck } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function DonatePage() {
  const { user } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [form, setForm] = useState({
    donor_name: user?.full_name || "",
    donor_email: user?.email || "",
    donor_phone: user?.phone || "",
    amount: "5000",
    note: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingOrder, setPendingOrder] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [depts, dons] = await Promise.all([
        financeApi.listDepartmentFunds(),
        financeApi.listDonations({ page_size: 10 }).catch(() => ({ results: [] })),
      ]);
      setDepartments(depts);
      setHistory(dons.results || []);
      setSelectedDept((prev) => {
        if (!depts.length) return null;
        if (!prev) return depts[0];
        return depts.find((d) => d.id === prev.id) || depts[0];
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load department funds."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleInitiate = async (e) => {
    e.preventDefault();
    if (!selectedDept) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await financeApi.initiateDonation({
        department: selectedDept.id,
        donor_name: form.donor_name,
        donor_email: form.donor_email,
        donor_phone: form.donor_phone,
        amount: form.amount,
        note: form.note,
      });
      setPendingOrder(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not initiate donation order."));
    } finally {
      setBusy(false);
    }
  };

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleOpenRazorpayCheckout = async () => {
    if (!pendingOrder) return;
    setBusy(true);
    setError("");
    const loaded = await loadRazorpayScript();
    if (!loaded) {
      setBusy(false);
      setError("Could not load Razorpay Checkout script. Check internet connectivity.");
      return;
    }
    const gw = pendingOrder.gateway;
    const don = pendingOrder.donation;
    const options = {
      key: gw.key_id,
      amount: gw.amount_paise,
      currency: gw.currency || "INR",
      name: "CivicPulse 2.0",
      description: `Department Donation — ${don.department_name}`,
      order_id: gw.order_id,
      prefill: {
        name: don.donor_name,
        email: don.donor_email,
        contact: form.donor_phone || "",
      },
      theme: { color: "#0F294A" },
      handler: async (response) => {
        try {
          const res = await financeApi.verifyDonation({
            order_id: response.razorpay_order_id,
            payment_id: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          });
          const rcpt = await financeApi.getDonationReceipt(res.donation.id);
          setPendingOrder(null);
          setReceipt(rcpt);
          load();
        } catch (err) {
          setError(getApiErrorMessage(err, "Backend signature verification failed."));
        } finally {
          setBusy(false);
        }
      },
      modal: {
        ondismiss: async () => {
          try {
            await financeApi.markDonationFailed({
              order_id: gw.order_id,
              reason: "Checkout closed by donor before completion.",
            });
            load();
          } catch {
            // keep UX clean
          } finally {
            setPendingOrder(null);
            setBusy(false);
          }
        },
      },
    };
    const rzp = new window.Razorpay(options);
    rzp.on("payment.failed", async (resp) => {
      try {
        await financeApi.markDonationFailed({
          order_id: gw.order_id,
          reason: resp?.error?.description || "Razorpay payment failed.",
        });
      } catch {
        // ignore secondary failure
      }
      setNotice(resp?.error?.description || "Payment failed at gateway. Department balance was not credited.");
      setPendingOrder(null);
      setBusy(false);
      load();
    });
    rzp.open();
  };

  const handleCompleteSandboxPayment = async () => {
    if (!pendingOrder) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await financeApi.sandboxCheckoutDonation({
        order_id: pendingOrder.gateway.order_id,
      });
      const rcpt = await financeApi.getDonationReceipt(res.donation.id);
      setPendingOrder(null);
      setReceipt(rcpt);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err, "Payment verification failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrFailOrder = async () => {
    if (!pendingOrder) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await financeApi.markDonationFailed({
        order_id: pendingOrder.gateway.order_id,
        reason: "Payment cancelled or simulated failure in checkout.",
      });
      setPendingOrder(null);
      setNotice("Donation order marked FAILED / cancelled. Department balance was not credited.");
      load();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not mark order failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleViewReceipt = async (donationId) => {
    try {
      const rcpt = await financeApi.getDonationReceipt(donationId);
      setReceipt(rcpt);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="Department-Wise Civic Donations"
      subtitle="Support specific municipal worker teams. Funds stay strictly isolated per department and trigger transparent wallet distributions."
    >
      <ErrorBanner message={error} onRetry={load} />
      {notice && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {notice}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Department Cards */}
          <div className="space-y-4 lg:col-span-7">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
              Select Target Department
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {departments.map((d) => {
                const active = selectedDept?.id === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDept(d)}
                    className={`text-left rounded-xl border p-4 transition shadow-sm ${
                      active
                        ? "border-civic-blue bg-blue-50/40 ring-2 ring-blue-100"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-civic-navy">
                        {d.code}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {d.active_workers_count} active workers
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-slate-900">
                      {d.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {d.description}
                    </p>
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Available Fund:</span>
                        <span className="font-mono font-semibold text-emerald-700">
                          {formatINR(d.available_balance)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Distribution Threshold:</span>
                        <span className="font-mono text-slate-700">
                          {formatINR(d.distribution_threshold)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-civic-blue"
                          style={{ width: `${d.threshold_progress_percent}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Recent Donations History */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Your Recent Donation History
                </h2>
              </div>
              {history.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No verified donations recorded for this account yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Tx ID</th>
                        <th className="px-4 py-2.5">Department</th>
                        <th className="px-4 py-2.5">Amount</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {history.map((h) => (
                        <tr key={h.id}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-civic-navy">
                            {h.transaction_id}
                          </td>
                          <td className="px-4 py-2.5">{h.department_name}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold">
                            {formatINR(h.amount)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                FINANCE_STATUS_META[h.status] || ""
                              }`}
                            >
                              {h.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {h.status === "SUCCESS" && (
                              <button
                                type="button"
                                onClick={() => handleViewReceipt(h.id)}
                                className="font-semibold text-civic-blue hover:underline"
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
              )}
            </div>
          </div>

          {/* Donation Checkout Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
                <HeartHandshake className="h-5 w-5 text-civic-blue" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Donate to {selectedDept?.name || "Department"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    100% isolated department fund · Backend signature verified
                  </p>
                </div>
              </div>

              <form onSubmit={handleInitiate} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Quick Amount (INR)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {["500", "2000", "10000", "50000", "100000"].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setForm({ ...form, amount: amt })}
                        className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                          form.amount === amt
                            ? "border-civic-blue bg-blue-50 text-civic-blue"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        ₹{Number(amt).toLocaleString("en-IN")}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Custom Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Donor Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.donor_name}
                    onChange={(e) => setForm({ ...form, donor_name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600">
                      Donor Email
                    </label>
                    <input
                      type="email"
                      required
                      value={form.donor_email}
                      onChange={(e) => setForm({ ...form, donor_email: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600">
                      Phone
                    </label>
                    <input
                      type="text"
                      value={form.donor_phone}
                      onChange={(e) => setForm({ ...form, donor_phone: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    placeholder="e.g. Support for road repair crew"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy || !selectedDept}
                  className="w-full rounded-lg bg-civic-navy px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {busy ? "Creating Gateway Order..." : `Proceed to Pay ${formatINR(form.amount)}`}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Gateway Verification Modal */}
      <Modal
        open={Boolean(pendingOrder)}
        title="Payment Gateway Verification"
        onClose={() => setPendingOrder(null)}
      >
        {pendingOrder && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-xs space-y-1">
              <p className="font-semibold text-civic-navy">
                Gateway Provider: {pendingOrder.gateway.provider}
              </p>
              <p>Order ID: <code>{pendingOrder.gateway.order_id}</code></p>
              <p>Department: {pendingOrder.donation.department_name}</p>
              <p>Amount: <strong>{formatINR(pendingOrder.donation.amount)}</strong></p>
            </div>
            <p className="text-xs text-slate-600">
              Department balance is credited only after backend HMAC-SHA256 payment signature verification succeeds.
            </p>
            {pendingOrder.gateway.provider === "RAZORPAY" ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleOpenRazorpayCheckout}
                className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? "Processing Razorpay Checkout..." : "Pay Now via Razorpay"}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleCompleteSandboxPayment}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? "Verifying Signature..." : "Complete Verified Sandbox Payment"}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelOrFailOrder}
              className="w-full rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
            >
              Cancel / Simulate Failed Payment
            </button>
          </div>
        )}
      </Modal>

      {/* Receipt Modal */}
      <Modal
        open={Boolean(receipt)}
        title="Official CivicPulse Donation Receipt"
        onClose={() => setReceipt(null)}
      >
        {receipt && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Payment Verified &amp; Credited</p>
                <p className="text-xs">Receipt #{receipt.receipt_number}</p>
              </div>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Transaction ID</span>
                <span className="font-mono font-semibold">{receipt.transaction_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Department</span>
                <span className="font-semibold">{receipt.department_name} ({receipt.department_code})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Donor</span>
                <span>{receipt.donor_name} ({receipt.donor_email})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount</span>
                <span className="font-mono font-bold text-slate-900">{formatINR(receipt.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Gateway Payment ID</span>
                <span className="font-mono">{receipt.gateway_payment_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Verified At</span>
                <span>{formatDateTime(receipt.verified_at)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Verified by backend signature
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
