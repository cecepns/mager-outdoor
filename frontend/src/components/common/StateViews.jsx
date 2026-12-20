import { PackageOpen, AlertCircle } from "lucide-react";

export function LoadingSkeleton({ rows = 5 }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-14 bg-slate-100 rounded-xl w-full" />
      ))}
    </div>
  );
}

export function EmptyState({ title = "Belum ada data", description = "Data akan muncul di sini.", action = null }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
        <PackageOpen className="w-7 h-7" />
      </div>
      <h4 className="text-base font-semibold text-slate-900">{title}</h4>
      <p className="text-sm text-slate-500 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message = "Gagal memuat data", onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center bg-rose-50/50 rounded-2xl border border-rose-100">
      <AlertCircle className="w-8 h-8 text-rose-500 mb-2" />
      <p className="text-sm font-medium text-rose-700">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 px-4 py-1.5 text-xs font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-700"
        >
          Coba Lagi
        </button>
      )}
    </div>
  );
}
