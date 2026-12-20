import { ChevronLeft, ChevronRight } from "lucide-react";
import AppSelect from "@/components/common/AppSelect";

const LIMIT_OPTIONS = [
  { value: 10, label: "10 / hal" },
  { value: 25, label: "25 / hal" },
  { value: 50, label: "50 / hal" },
  { value: 100, label: "100 / hal" },
];

export default function Pagination({
  page,
  limit,
  total,
  totalPages,
  onPageChange,
  onLimitChange,
}) {
  const getPageNumbers = () => {
    const pages = [];
    const maxButtons = 5;
    let start = Math.max(1, page - Math.floor(maxButtons / 2));
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <span>
          Total <strong className="text-slate-900">{total}</strong> data
        </span>
        {onLimitChange && (
          <div className="w-32">
            <AppSelect
              options={LIMIT_OPTIONS}
              value={limit}
              onChange={(val) => onLimitChange(Number(val) || 10)}
              isSearchable={false}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>

        {getPageNumbers().map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onPageChange(num)}
            className={`w-9 h-9 text-sm font-medium rounded-lg transition-colors ${
              num === page
                ? "bg-emerald-600 text-white shadow-sm"
                : "border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {num}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
