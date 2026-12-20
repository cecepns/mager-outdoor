import { useEffect, useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Printer, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatDateID, formatRupiah } from "@/utils/formatters";
import AppSelect from "@/components/common/AppSelect";
import Modal from "@/components/common/Modal";
import StatusBadge from "@/components/common/StatusBadge";
import ReceiptModal from "@/components/common/ReceiptModal";
import { ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

const STATUS_OPTIONS = [
  { value: "", label: "Semua Status (Kecuali Batal)" },
  { value: "pending", label: "Menunggu" },
  { value: "confirmed", label: "Dikonfirmasi" },
  { value: "ongoing", label: "Sedang Disewa" },
  { value: "returned", label: "Dikembalikan" },
  { value: "cancelled", label: "Dibatalkan" },
];

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export default function BookingCalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()));
  const [statusFilter, setStatusFilter] = useState("");
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedDay, setSelectedDay] = useState(null);
  const [receiptBooking, setReceiptBooking] = useState(null);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const fetchMonthBookings = async () => {
    setLoading(true);
    setError("");
    try {
      const overlapStart = format(calendarDays[0], "yyyy-MM-dd");
      const overlapEnd = format(calendarDays[calendarDays.length - 1], "yyyy-MM-dd");
      const res = await request({
        url: API_ENDPOINTS.BOOKINGS.LIST,
        params: {
          overlap_start: overlapStart,
          overlap_end: overlapEnd,
          status: statusFilter || undefined,
        },
      });
      const rows = (res.data || []).filter((b) =>
        statusFilter ? true : b.status !== "cancelled"
      );
      setBookings(rows);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMonthBookings();
  }, [currentMonth, statusFilter]);

  // Map each YYYY-MM-DD to events on that day
  const dayEventsMap = useMemo(() => {
    const map = new Map();
    for (const day of calendarDays) {
      const key = format(day, "yyyy-MM-dd");
      const events = [];
      for (const b of bookings) {
        const start = b.start_date;
        const end = b.end_date;
        if (key >= start && key <= end) {
          let type = "ongoing";
          if (key === start && key === end) type = "same_day";
          else if (key === start) type = "pickup";
          else if (key === end) type = "return";
          events.push({ booking: b, type });
        }
      }
      map.set(key, events);
    }
    return map;
  }, [calendarDays, bookings]);

  const selectedDayEvents = useMemo(() => {
    if (!selectedDay) return [];
    const key = format(selectedDay, "yyyy-MM-dd");
    return dayEventsMap.get(key) || [];
  }, [selectedDay, dayEventsMap]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Kalender Booking</h2>
          <p className="text-sm text-slate-500">
            Pantau jadwal pengambilan (ambil) dan pengembalian alat setiap tanggal
          </p>
        </div>

        <div className="w-full sm:w-64">
          <AppSelect
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
            isSearchable={false}
          />
        </div>
      </div>

      {/* Calendar Controls & Legend */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 min-w-[160px] text-center capitalize">
              {format(currentMonth, "MMMM yyyy", { locale: idLocale })}
            </h3>
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentMonth(startOfMonth(new Date()))}
              className="ml-1 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Hari Ini
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Ambil
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Kembali
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Sedang Sewa
            </span>
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchMonthBookings} />
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                {WEEKDAYS.map((dayName) => (
                  <div
                    key={dayName}
                    className="text-center text-xs font-semibold text-slate-500 py-2 bg-slate-50 rounded-lg"
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Day Cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((day) => {
                  const key = format(day, "yyyy-MM-dd");
                  const events = dayEventsMap.get(key) || [];
                  const inMonth = isSameMonth(day, currentMonth);
                  const today = isToday(day);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`min-h-[104px] p-2 rounded-xl border text-left flex flex-col gap-1 transition-colors hover:border-emerald-400 ${
                        inMonth
                          ? "bg-white border-slate-200"
                          : "bg-slate-50/60 border-slate-100 text-slate-400"
                      } ${today ? "ring-2 ring-emerald-500/40 border-emerald-500" : ""}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                            today
                              ? "bg-emerald-600 text-white"
                              : inMonth
                              ? "text-slate-800"
                              : "text-slate-400"
                          }`}
                        >
                          {format(day, "d")}
                        </span>
                        {events.length > 0 && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            {events.length}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 w-full overflow-hidden">
                        {events.slice(0, 3).map(({ booking, type }) => {
                          const badgeClass =
                            type === "pickup" || type === "same_day"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : type === "return"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-sky-50 text-sky-800 border-sky-200";
                          const prefix =
                            type === "pickup"
                              ? "Ambil:"
                              : type === "return"
                              ? "Kembali:"
                              : type === "same_day"
                              ? "Ambil/Kembali:"
                              : "Sewa:";

                          return (
                            <div
                              key={`${booking.id}-${type}`}
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${badgeClass}`}
                            >
                              {prefix} {booking.customer_name}
                            </div>
                          );
                        })}
                        {events.length > 3 && (
                          <div className="text-[10px] font-semibold text-slate-500 pl-1">
                            +{events.length - 3} lainnya
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Day Detail Modal */}
      <Modal
        isOpen={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={
          selectedDay
            ? `Jadwal Tanggal ${format(selectedDay, "dd MMMM yyyy", { locale: idLocale })}`
            : ""
        }
        maxWidth="max-w-xl"
      >
        {selectedDayEvents.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">
            Tidak ada jadwal pengambilan atau pengembalian pada tanggal ini.
          </p>
        ) : (
          <div className="space-y-3">
            {selectedDayEvents.map(({ booking, type }) => (
              <div
                key={booking.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {booking.booking_code}
                    </span>
                    {type === "pickup" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                        <ArrowUpRight className="w-3 h-3" /> Jadwal Ambil
                      </span>
                    )}
                    {type === "return" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                        <ArrowDownLeft className="w-3 h-3" /> Jadwal Kembali
                      </span>
                    )}
                    {type === "same_day" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                        Ambil &amp; Kembali
                      </span>
                    )}
                    {type === "ongoing" && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-semibold">
                        Sedang Disewa
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={booking.payment_status} />
                    <StatusBadge status={booking.status} />
                  </div>
                </div>

                <div className="text-xs text-slate-600 flex flex-wrap justify-between gap-2">
                  <span>
                    Penyewa: <strong className="text-slate-900">{booking.customer_name}</strong> (
                    {booking.customer_phone})
                  </span>
                  <span>
                    {formatDateID(booking.start_date)} - {formatDateID(booking.end_date)} (
                    {booking.duration_days} Hari)
                  </span>
                </div>

                <div className="text-xs text-slate-700 bg-white rounded-lg p-2.5 border border-slate-200 space-y-1">
                  {(booking.items || []).map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {it.quantity}x {it.gear_name}
                      </span>
                      <span className="font-semibold">{formatRupiah(it.subtotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm font-bold text-emerald-700">
                    Total: {formatRupiah(booking.total_amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReceiptBooking(booking)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Struk
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ReceiptModal
        isOpen={Boolean(receiptBooking)}
        onClose={() => setReceiptBooking(null)}
        booking={receiptBooking}
        allowThermal={true}
      />
    </div>
  );
}
