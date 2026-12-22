import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { WorkerLayout } from "../components/WorkerLayout";
import { getApiErrorMessage } from "../services/api";
import { notificationsApi } from "../services/civicService";
import { formatDateTime } from "../utils/formatters";

export function WorkerNotificationsPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await notificationsApi.list({ page });
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load notifications."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <WorkerLayout
      title="Worker Notifications"
      subtitle="Wallet credits, department fund distributions, and withdrawal status alerts"
    >
      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <CheckCheck className="h-4 w-4 text-emerald-600" />
          Mark All Read
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No notifications"
          description="Alerts for wallet credits and withdrawal updates will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {data.results.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 p-4 ${
                  !n.is_read ? "bg-emerald-50/40" : "bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-emerald-100 p-2 text-emerald-700">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDateTime(n.created_at)}
                    </p>
                  </div>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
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
