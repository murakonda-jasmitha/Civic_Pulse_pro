import React from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";

export function Pagination({ page, totalPages, totalCount, onPageChange }) {
  if (!totalPages || totalPages <= 1) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-civic-subtle px-4 py-3 caption-4 text-slate-600">
      <span>
        Page <strong className="font-mono text-slate-900">{page}</strong> of{" "}
        <strong className="font-mono text-slate-900">{totalPages}</strong> ({totalCount} total)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 button-xsm text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 active:scale-[0.98] civic-focus disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CaretLeft className="h-3.5 w-3.5" weight="bold" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 button-xsm text-slate-700 transition duration-hover ease-civic hover:bg-slate-50 active:scale-[0.98] civic-focus disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>Next</span>
          <CaretRight className="h-3.5 w-3.5" weight="bold" />
        </button>
      </div>
    </div>
  );
}
