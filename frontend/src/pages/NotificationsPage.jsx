import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bell, BellRinging, Checks } from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { Button, Card, TableSkeleton } from "../components/ui";
import { useNotifications } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { notificationsApi } from "../services/civicService";
import { formatDateTime } from "../utils/formatters";

export function NotificationsPage() {
  const toast = useToast();
  const { setUnreadCount, decrementUnreadCount, clearUnreadCount } =
    useNotifications();

  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (filterUnread) params.is_read = "false";
      const res = await notificationsApi.list(params);
      setData(res);
      if (typeof res?.unread_count === "number") {
        setUnreadCount(res.unread_count);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load notifications."));
    } finally {
      setLoading(false);
    }
  }, [page, filterUnread, setUnreadCount]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      decrementUnreadCount();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationsApi.markAllRead();
      clearUnreadCount();
      toast.success("All notifications marked as read.", "Inbox cleared");
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <AppLayout
      title="Notification Center"
      subtitle="Status updates, SLA escalation alerts, and citizen resolution confirmations"
    >
      <Card padding="md" className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setFilterUnread(false);
              }}
              className={`rounded-lg border px-3 py-2 button-xsm transition duration-hover ease-civic civic-focus ${
                !filterUnread
                  ? "border-civic-navy bg-civic-navy text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              All notifications
            </button>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setFilterUnread(true);
              }}
              className={`rounded-lg border px-3 py-2 button-xsm transition duration-hover ease-civic civic-focus ${
                filterUnread
                  ? "border-civic-navy bg-civic-navy text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Unread ({data?.unread_count ?? 0})
            </button>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={Checks}
            loading={markingAll}
            disabled={!data?.unread_count}
            onClick={handleMarkAllRead}
          >
            Mark all read
          </Button>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={5} columns={3} />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No notifications"
          description="You are caught up. Updates on your complaints and SLA alerts appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <div className="divide-y divide-slate-100">
            {data.results.map((n) => (
              <div
                key={n.id}
                className={`flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-start ${
                  !n.is_read ? "bg-civic-sky/60" : "bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 rounded-lg border p-2 shrink-0 ${
                      !n.is_read
                        ? "border-blue-200 bg-white text-civic-blue"
                        : "border-slate-200 bg-civic-subtle text-slate-500"
                    }`}
                  >
                    {!n.is_read ? (
                      <BellRinging className="h-4 w-4" weight="fill" />
                    ) : (
                      <Bell className="h-4 w-4" weight="regular" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="title-4 text-slate-900">{n.title}</h3>
                      {!n.is_read && (
                        <span className="rounded-full bg-civic-blue px-2 py-0.5 caption-4 text-white">
                          Unread
                        </span>
                      )}
                    </div>
                    <p className="body-6 mt-1 text-slate-600">{n.message}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 caption-5 text-slate-500">
                      <span>{formatDateTime(n.created_at)}</span>
                      {n.complaint && (
                        <Link
                          to={`/complaints/${n.complaint}`}
                          className="inline-flex items-center gap-1 button-xsm text-civic-blue hover:underline civic-focus rounded"
                        >
                          <span>View {n.complaint_reference}</span>
                          <ArrowRight className="h-3.5 w-3.5" weight="bold" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {!n.is_read && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => handleMarkRead(n.id)}
                    className="shrink-0 self-start"
                  >
                    Mark read
                  </Button>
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
