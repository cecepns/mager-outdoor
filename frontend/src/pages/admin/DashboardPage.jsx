import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Tent, Package, CalendarCheck2, Wallet, ArrowRight } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatDateID, formatRupiah } from "@/utils/formatters";
import StatusBadge from "@/components/common/StatusBadge";
import { ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchStats = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request({ url: API_ENDPOINTS.DASHBOARD.STATS });
      setStats(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={fetchStats} />;

  const cards = [
    {
      label: "Jenis Alat Camping",
      value: stats?.total_gears || 0,
      icon: Tent,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Total Unit Stok",
      value: stats?.total_stock || 0,
      icon: Package,
      color: "bg-sky-50 text-sky-600",
    },
    {
      label: "Booking Aktif",
      value: stats?.active_bookings || 0,
      icon: CalendarCheck2,
      color: "bg-amber-50 text-amber-600",
    },
    {
      label: "Total Pendapatan",
      value: formatRupiah(stats?.total_revenue || 0),
      icon: Wallet,
      color: "bg-violet-50 text-violet-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Ringkasan Operasional</h2>
        <p className="text-sm text-slate-500">Pantau stok alat camping dan transaksi penyewaan</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4 shadow-sm"
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}>
                <Icon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="text-xl font-extrabold text-slate-900 truncate">{card.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-900">Booking Terbaru</h3>
          <Link
            to="/admin/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Kelola Semua <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 uppercase bg-slate-50">
              <tr>
                <th className="px-4 py-3 rounded-l-xl">Kode</th>
                <th className="px-4 py-3">Penyewa</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Bayar</th>
                <th className="px-4 py-3 rounded-r-xl">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(stats?.recentBookings || []).map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                    {b.booking_code}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{b.customer_name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDateID(b.start_date)} - {formatDateID(b.end_date)} ({b.duration_days}h)
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {formatRupiah(b.total_amount)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={b.payment_status} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={b.status} />
                  </td>
                </tr>
              ))}
              {(!stats?.recentBookings || stats.recentBookings.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500 text-xs">
                    Belum ada transaksi booking.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
