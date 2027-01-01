import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle, Info, Warning, WarningCircle, X } from "@phosphor-icons/react";
import { toastVariants } from "../utils/motion";

const ToastContext = createContext(null);

const TONE_META = {
  success: {
    icon: CheckCircle,
    container: "border-emerald-200 bg-white text-slate-900",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  error: {
    icon: WarningCircle,
    container: "border-red-200 bg-white text-slate-900",
    badge: "bg-red-50 text-red-700 border-red-200",
  },
  warning: {
    icon: Warning,
    container: "border-amber-200 bg-white text-slate-900",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  info: {
    icon: Info,
    container: "border-blue-200 bg-white text-slate-900",
    badge: "bg-blue-50 text-civic-blue border-blue-200",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, tone = "info", duration = 4500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, tone }]);
      if (duration > 0) {
        window.setTimeout(() => {
          dismissToast(id);
        }, duration);
      }
      return id;
    },
    [dismissToast]
  );

  const api = useMemo(
    () => ({
      show: addToast,
      dismiss: dismissToast,
      success: (message, title = "Completed") =>
        addToast({ title, message, tone: "success" }),
      error: (message, title = "Request failed") =>
        addToast({ title, message, tone: "error", duration: 6000 }),
      warning: (message, title = "Attention needed") =>
        addToast({ title, message, tone: "warning" }),
      info: (message, title = "Notice") =>
        addToast({ title, message, tone: "info" }),
    }),
    [addToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-label="System notifications"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-96"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => {
            const meta = TONE_META[item.tone] || TONE_META.info;
            const Icon = meta.icon;
            return (
              <motion.div
                key={item.id}
                layout
                variants={toastVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="status"
                className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3 shadow-floating ${meta.container}`}
              >
                <div className={`rounded-lg border p-2 shrink-0 ${meta.badge}`}>
                  <Icon className="h-4 w-4" weight="fill" />
                </div>
                <div className="min-w-0 flex-1">
                  {item.title && (
                    <p className="title-4 text-slate-900">{item.title}</p>
                  )}
                  {item.message && (
                    <p className="caption-2 mt-0.5 text-slate-600">
                      {item.message}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-slate-400 transition duration-hover ease-civic hover:bg-slate-100 hover:text-slate-700 civic-focus"
                >
                  <X className="h-4 w-4" weight="bold" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}
