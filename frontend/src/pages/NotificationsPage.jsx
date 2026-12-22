import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { getApiErrorMessage } from "../services/api";
import { notificationsApi } from "../services/civicService";
import { formatDateTime } from "../utils/formatters";

export function NotificationsPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (filterUnread) params.is_read = "false";
      const res = await notificationsApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load notifications."));
    } finally {
      setLoading(false);
    }
  }, [page, filterUnread]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="Notification Center"
      subtitle="Status updates, SLA escalation alerts, and resolution confirmations"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setFilterUnread(false);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              !filterUnread
                ? "bg-civic-navy text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            All Notifications
          </button>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setFilterUnread(true);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              filterUnread
                ? "bg-civic-navy text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Unread ({data?.unread_count ?? 0})
          </button>
        </div>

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
          description="You are all caught up. Updates on your complaints and SLA alerts will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {data.results.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-4 p-4 ${
                  !n.is_read ? "bg-blue-50/40" : "bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 rounded-lg p-2 ${
                      !n.is_read
                        ? "bg-blue-100 text-civic-blue"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {n.title}
                      </h3>
                      {!n.is_read && (
                        <span className="rounded-full bg-civic-blue px-2 py-0.5 text-[10px] font-semibold text-white">
                          New
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span>{formatDateTime(n.created_at)}</span>
                      {n.complaint && (
                        <Link
                          to={`/complaints/${n.complaint}`}
                          className="font-semibold text-civic-blue hover:underline"
                        >
                          View {n.complaint_reference} →
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
    </AppLayout>
  );
}
