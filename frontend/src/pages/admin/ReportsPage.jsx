import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import * as XLSX from "xlsx";
import { endOfMonth, startOfMonth, subDays } from "date-fns";
import { FileSpreadsheet, Search, Printer, Wallet, CalendarCheck2, Receipt } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatDateID, formatRupiah, toISODate } from "@/utils/formatters";
import { useDebounce } from "@/hooks/useDebounce";
import AppSelect from "@/components/common/AppSelect";
import AppDatePicker from "@/components/common/AppDatePicker";
import Pagination from "@/components/common/Pagination";
import StatusBadge from "@/components/common/StatusBadge";
import ReceiptModal from "@/components/common/ReceiptModal";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

const BOOKING_STATUS_OPTIONS = [
  { value: "", label: "Semua Status" },
  { value: "pending", label: "Menunggu" },
  { value: "confirmed", label: "Dikonfirmasi" },
  { value: "ongoing", label: "Sedang Disewa" },
  { value: "returned", label: "Dikembalikan" },
  { value: "cancelled", label: "Dibatalkan" },
];

const PAYMENT_STATUS_OPTIONS = [
  { value: "", label: "Semua Pembayaran" },
  { value: "unpaid", label: "Belum Bayar" },
  { value: "dp", label: "DP" },
  { value: "paid", label: "Lunas" },
];

export default function ReportsPage() {
  const [bookings, setBookings] = useState([]);
  const [summary, setSummary] = useState({
    total_transactions: 0,
    total_revenue: 0,
    total_dp: 0,
    total_remaining: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  // Filters & Pagination
  const [startDate, setStartDate] = useState(() => startOfMonth(new Date()));
  const [endDate, setEndDate] = useState(() => endOfMonth(new Date()));
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  const [receiptBooking, setReceiptBooking] = useState(null);

  const fetchReport = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request({
        url: API_ENDPOINTS.BOOKINGS.REPORT,
        params: {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter || undefined,
          payment_status: paymentFilter || undefined,
          start_date: startDate ? toISODate(startDate) : undefined,
          end_date: endDate ? toISODate(endDate) : undefined,
        },
      });
      setBookings(res.data || []);
      setSummary(
        res.summary || {
          total_transactions: 0,
          total_revenue: 0,
          total_dp: 0,
          total_remaining: 0,
        }
      );
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [page, limit, debouncedSearch, statusFilter, paymentFilter, startDate, endDate]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await request({
        url: API_ENDPOINTS.BOOKINGS.REPORT,
        params: {
          export_all: "true",
          search: debouncedSearch,
          status: statusFilter || undefined,
          payment_status: paymentFilter || undefined,
          start_date: startDate ? toISODate(startDate) : undefined,
          end_date: endDate ? toISODate(endDate) : undefined,
        },
      });
      const rows = res.data || [];
      if (rows.length === 0) {
        toast.error("Tidak ada data untuk diekspor pada rentang waktu ini");
        return;
      }

      const excelRows = rows.map((b, index) => {
        const total = Number(b.total_amount) || 0;
        const dp = Number(b.dp_amount) || 0;
        const sisa = Math.max(0, total - dp);
        const itemsText = (b.items || [])
          .map((it) => `${it.quantity}x ${it.gear_name}`)
          .join(", ");

        return {
          No: index + 1,
          "Kode Booking": b.booking_code,
          "Nama Penyewa": b.customer_name,
          "No. HP / WA": b.customer_phone,
          "Tanggal Ambil": b.start_date,
          "Tanggal Kembali": b.end_date,
          "Durasi (Hari)": b.duration_days,
          "Alat Disewa": itemsText,
          "Total Harga (Rp)": total,
          "DP / Dibayar (Rp)": dp,
          "Sisa Tagihan (Rp)": sisa,
          "Status Pembayaran": String(b.payment_status || "").toUpperCase(),
          "Status Sewa": String(b.status || "").toUpperCase(),
          Catatan: b.notes || "-",
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      worksheet["!cols"] = [
        { wch: 5 },
        { wch: 20 },
        { wch: 22 },
        { wch: 16 },
        { wch: 14 },
        { wch: 14 },
        { wch: 13 },
        { wch: 42 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 15 },
        { wch: 25 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan Booking");

      const startLabel = startDate ? toISODate(startDate) : "awal";
      const endLabel = endDate ? toISODate(endDate) : "akhir";
      XLSX.writeFile(workbook, `Laporan-Mager-Outdoor_${startLabel}_sd_${endLabel}.xlsx`);
      toast.success(`Berhasil export ${rows.length} transaksi ke Excel`);
    } catch (err) {
      toast.error(err.message || "Gagal export Excel");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Laporan Transaksi</h2>
          <p className="text-sm text-slate-500">
            Filter rentang tanggal penyewaan dan export laporan ke format Excel (.xlsx)
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          disabled={exporting || loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50 transition-colors"
        >
          <FileSpreadsheet className="w-4 h-4" />
          {exporting ? "Menyiapkan Excel..." : "Export Excel (.xlsx)"}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Total Transaksi</p>
            <p className="text-xl font-extrabold text-slate-900">{summary.total_transactions}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Total Omzet</p>
            <p className="text-xl font-extrabold text-slate-900">
              {formatRupiah(summary.total_revenue)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Total DP / Masuk</p>
            <p className="text-xl font-extrabold text-slate-900">{formatRupiah(summary.total_dp)}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Sisa Belum Lunas</p>
            <p className="text-xl font-extrabold text-slate-900">
              {formatRupiah(summary.total_remaining)}
            </p>
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <span className="text-xs font-medium text-slate-500">Preset Rentang:</span>
          <button
            type="button"
            onClick={() => {
              setStartDate(subDays(new Date(), 7));
              setEndDate(new Date());
              setPage(1);
            }}
            className="px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            7 Hari Terakhir
          </button>
          <button
            type="button"
            onClick={() => {
              setStartDate(startOfMonth(new Date()));
              setEndDate(endOfMonth(new Date()));
              setPage(1);
            }}
            className="px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={() => {
              setStartDate(null);
              setEndDate(null);
              setPage(1);
            }}
            className="px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            Semua Waktu
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-2">
            <AppDatePicker
              selected={startDate}
              onChange={(d) => {
                setStartDate(d);
                setPage(1);
              }}
              placeholderText="Dari tanggal"
              isClearable
            />
          </div>
          <div className="lg:col-span-2">
            <AppDatePicker
              selected={endDate}
              onChange={(d) => {
                setEndDate(d);
                setPage(1);
              }}
              placeholderText="Sampai tanggal"
              isClearable
            />
          </div>
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari kode, nama, atau no HP..."
              className="w-full h-10 pl-10 pr-4 text-sm bg-slate-50 border border-slate-200 rounded-[0.625rem] focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
          <div className="lg:col-span-2">
            <AppSelect
              options={BOOKING_STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              isSearchable={false}
            />
          </div>
          <div className="lg:col-span-2">
            <AppSelect
              options={PAYMENT_STATUS_OPTIONS}
              value={paymentFilter}
              onChange={(val) => {
                setPaymentFilter(val);
                setPage(1);
              }}
              isSearchable={false}
            />
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchReport} />
        ) : bookings.length === 0 ? (
          <EmptyState
            title="Tidak ada data transaksi"
            description="Coba ubah rentang tanggal atau filter status untuk melihat laporan."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 rounded-l-xl">Kode</th>
                    <th className="px-4 py-3">Penyewa</th>
                    <th className="px-4 py-3">Periode</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">DP</th>
                    <th className="px-4 py-3">Bayar</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 rounded-r-xl text-right">Struk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                        {b.booking_code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{b.customer_name}</p>
                        <p className="text-xs text-slate-500">{b.customer_phone}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateID(b.start_date)} - {formatDateID(b.end_date)} ({b.duration_days}h)
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                        {formatRupiah(b.total_amount)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatRupiah(b.dp_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.payment_status} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptBooking(b)}
                          className="p-2 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                          title="Cetak Struk"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              onLimitChange={(val) => {
                setLimit(val);
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      <ReceiptModal
        isOpen={Boolean(receiptBooking)}
        onClose={() => setReceiptBooking(null)}
        booking={receiptBooking}
        allowThermal={true}
      />
    </div>
  );
}
