const STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  confirmed: "bg-sky-50 text-sky-700 border-sky-200",
  ongoing: "bg-emerald-50 text-emerald-700 border-emerald-200",
  returned: "bg-slate-100 text-slate-700 border-slate-200",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200",
  available: "bg-emerald-50 text-emerald-700 border-emerald-200",
  maintenance: "bg-amber-50 text-amber-700 border-amber-200",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
  unpaid: "bg-rose-50 text-rose-700 border-rose-200",
  dp: "bg-amber-50 text-amber-700 border-amber-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const STATUS_LABELS = {
  pending: "Menunggu",
  confirmed: "Dikonfirmasi",
  ongoing: "Sedang Disewa",
  returned: "Dikembalikan",
  cancelled: "Dibatalkan",
  available: "Tersedia",
  maintenance: "Perawatan",
  inactive: "Nonaktif",
  unpaid: "Belum Bayar",
  dp: "DP",
  paid: "Lunas",
};

export default function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";
  const label = STATUS_LABELS[status] || status;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full border ${style}`}
    >
      {label}
    </span>
  );
}
