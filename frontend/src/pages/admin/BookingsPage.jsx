import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { addDays } from "date-fns";
import { Plus, Minus, Search, Pencil, Trash2, Printer, X, Tent } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import {
  calcDurationDays,
  calculateOptimalPrice,
  formatDateID,
  formatRupiah,
  getImageUrl,
  toISODate,
} from "@/utils/formatters";
import { useDebounce } from "@/hooks/useDebounce";
import AppSelect from "@/components/common/AppSelect";
import CurrencyInput from "@/components/common/CurrencyInput";
import AppDatePicker from "@/components/common/AppDatePicker";
import Modal from "@/components/common/Modal";
import Pagination from "@/components/common/Pagination";
import StatusBadge from "@/components/common/StatusBadge";
import ReceiptModal from "@/components/common/ReceiptModal";
import { confirmToast } from "@/components/common/ConfirmToast";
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

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [gears, setGears] = useState([]);
  const [gearGroups, setGearGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [filterStartDate, setFilterStartDate] = useState(null);
  const [filterEndDate, setFilterEndDate] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  // Modals
  const [receiptBooking, setReceiptBooking] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Create Walk-in Form
  const [createForm, setCreateForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_id_number: "",
    start_date: new Date(),
    end_date: addDays(new Date(), 2),
    dp_amount: 0,
    payment_status: "unpaid",
    status: "confirmed",
    notes: "",
    items: [],
  });
  const [selectedGearId, setSelectedGearId] = useState("");
  const [posSearch, setPosSearch] = useState("");
  const [posGroupId, setPosGroupId] = useState("");

  // Edit Form
  const [editForm, setEditForm] = useState({
    status: "pending",
    payment_status: "unpaid",
    dp_amount: 0,
    notes: "",
  });

  useEffect(() => {
    request({ url: API_ENDPOINTS.GEARS.LIST, params: { limit: 100, status: "available" } })
      .then((res) => setGears(res.data || []))
      .catch(() => {});
    request({ url: API_ENDPOINTS.GEAR_GROUPS.LIST, params: { limit: 100 } })
      .then((res) => setGearGroups(res.data || []))
      .catch(() => {});
  }, []);

  const fetchBookings = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request({
        url: API_ENDPOINTS.BOOKINGS.LIST,
        params: {
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter || undefined,
          payment_status: paymentFilter || undefined,
          start_date: filterStartDate ? toISODate(filterStartDate) : undefined,
          end_date: filterEndDate ? toISODate(filterEndDate) : undefined,
        },
      });
      setBookings(res.data || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [page, limit, debouncedSearch, statusFilter, paymentFilter, filterStartDate, filterEndDate]);

  const gearOptions = useMemo(
    () =>
      gears.map((g) => ({
        value: g.id,
        label: `${g.name} (Stok: ${g.stock} • ${formatRupiah(g.price_1_day)}/h)`,
        gear: g,
      })),
    [gears]
  );

  const posGroupOptions = useMemo(
    () => [
      { value: "", label: "Semua Group" },
      ...gearGroups.map((grp) => ({ value: grp.id, label: grp.name })),
    ],
    [gearGroups]
  );

  const filteredPosGears = useMemo(() => {
    return gears.filter((g) => {
      const matchGroup = !posGroupId || String(g.group_id) === String(posGroupId);
      const q = posSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        g.name.toLowerCase().includes(q) ||
        (g.category_name || "").toLowerCase().includes(q) ||
        (g.group_name || "").toLowerCase().includes(q);
      return matchGroup && matchSearch;
    });
  }, [gears, posGroupId, posSearch]);

  const addGearById = (gearId) => {
    if (!gearId) return;
    setCreateForm((prev) => {
      const exists = prev.items.find((i) => Number(i.gear_id) === Number(gearId));
      if (exists) {
        return {
          ...prev,
          items: prev.items.map((i) =>
            Number(i.gear_id) === Number(gearId)
              ? { ...i, quantity: (Number(i.quantity) || 1) + 1 }
              : i
          ),
        };
      }
      return { ...prev, items: [...prev.items, { gear_id: Number(gearId), quantity: 1 }] };
    });
  };

  const createDuration = useMemo(
    () => calcDurationDays(createForm.start_date, createForm.end_date),
    [createForm.start_date, createForm.end_date]
  );

  const createSummary = useMemo(() => {
    let total = 0;
    const calculated = createForm.items.map((item) => {
      const gear = gears.find((g) => Number(g.id) === Number(item.gear_id));
      if (!gear) return { ...item, gear_name: "-", unit_price: 0, subtotal: 0, pricing_note: "" };
      const calc = calculateOptimalPrice(gear.price_1_day, gear.pricing_tiers, createDuration);
      const qty = Math.max(1, Number(item.quantity) || 1);
      const subtotal = calc.unitPrice * qty;
      total += subtotal;
      return {
        ...item,
        gear_name: gear.name,
        unit_price: calc.unitPrice,
        subtotal,
        pricing_note: calc.pricingNote,
      };
    });
    return { items: calculated, total };
  }, [createForm.items, gears, createDuration]);

  const addGearToCreate = () => {
    if (!selectedGearId) return;
    setCreateForm((prev) => {
      const exists = prev.items.find((i) => Number(i.gear_id) === Number(selectedGearId));
      if (exists) {
        return {
          ...prev,
          items: prev.items.map((i) =>
            Number(i.gear_id) === Number(selectedGearId)
              ? { ...i, quantity: i.quantity + 1 }
              : i
          ),
        };
      }
      return { ...prev, items: [...prev.items, { gear_id: Number(selectedGearId), quantity: 1 }] };
    });
    setSelectedGearId("");
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.customer_name.trim() || !createForm.customer_phone.trim()) {
      toast.error("Nama penyewa dan No HP/WA wajib diisi");
      return;
    }
    if (createForm.items.length === 0) {
      toast.error("Pilih minimal 1 alat camping");
      return;
    }

    setSubmitting(true);
    try {
      const res = await request({
        url: API_ENDPOINTS.BOOKINGS.LIST,
        method: "POST",
        data: {
          ...createForm,
          dp_amount: Number(createForm.dp_amount) || 0,
          items: createForm.items.map((i) => ({
            gear_id: i.gear_id,
            quantity: Math.max(1, Number(i.quantity) || 1),
          })),
          start_date: toISODate(createForm.start_date),
          end_date: toISODate(createForm.end_date),
        },
      });
      toast.success(`Booking ${res.data.booking_code} berhasil dibuat`);
      setIsCreateOpen(false);
      setCreateForm({
        customer_name: "",
        customer_phone: "",
        customer_id_number: "",
        start_date: new Date(),
        end_date: addDays(new Date(), 2),
        dp_amount: 0,
        payment_status: "unpaid",
        status: "confirmed",
        notes: "",
        items: [],
      });
      fetchBookings();
      setReceiptBooking(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (booking) => {
    setEditingBooking(booking);
    setEditForm({
      status: booking.status,
      payment_status: booking.payment_status,
      dp_amount: booking.dp_amount || 0,
      notes: booking.notes || "",
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await request({
        url: API_ENDPOINTS.BOOKINGS.DETAIL(editingBooking.id),
        method: "PUT",
        data: editForm,
      });
      toast.success("Status booking berhasil diperbarui");
      setEditingBooking(null);
      fetchBookings();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (booking) => {
    const ok = await confirmToast({
      title: "Hapus Booking",
      message: `Yakin ingin menghapus booking ${booking.booking_code}?`,
    });
    if (!ok) return;
    try {
      await request({ url: API_ENDPOINTS.BOOKINGS.DETAIL(booking.id), method: "DELETE" });
      toast.success("Booking berhasil dihapus");
      fetchBookings();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Management Booking</h2>
          <p className="text-sm text-slate-500">
            Kelola jadwal sewa, status pembayaran, dan cetak struk thermal Bluetooth
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Booking Baru
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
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
              placeholder="Status"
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
              placeholder="Pembayaran"
            />
          </div>

          <div className="lg:col-span-2">
            <AppDatePicker
              selected={filterStartDate}
              onChange={(date) => {
                setFilterStartDate(date);
                setPage(1);
              }}
              placeholderText="Dari tanggal"
              isClearable
            />
          </div>

          <div className="lg:col-span-2">
            <AppDatePicker
              selected={filterEndDate}
              onChange={(date) => {
                setFilterEndDate(date);
                setPage(1);
              }}
              placeholderText="Sampai tanggal"
              isClearable
            />
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchBookings} />
        ) : bookings.length === 0 ? (
          <EmptyState title="Belum ada booking" description="Data booking penyewaan akan muncul di sini." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 rounded-l-xl">Kode</th>
                    <th className="px-4 py-3">Penyewa</th>
                    <th className="px-4 py-3">Tanggal Sewa</th>
                    <th className="px-4 py-3">Alat</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Bayar</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 rounded-r-xl text-right">Aksi</th>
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
                        <p>{formatDateID(b.start_date)} - {formatDateID(b.end_date)}</p>
                        <span className="font-semibold text-emerald-700">{b.duration_days} Hari</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-[200px]">
                        {(b.items || []).map((it, idx) => (
                          <div key={idx} className="truncate">
                            {it.quantity}x {it.gear_name}
                          </div>
                        ))}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                        {formatRupiah(b.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.payment_status} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setReceiptBooking(b)}
                            className="p-2 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                            title="Cetak Struk Thermal"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(b)}
                            className="p-2 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                            title="Edit Status"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(b)}
                            className="p-2 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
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

      {/* Create Booking Modal (Kasir / POS) */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Kasir Booking Sewa (Walk-in)"
        maxWidth="max-w-5xl"
      >
        <form onSubmit={handleCreateSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: POS Product Catalog */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* Quick Dropdown Picker with Images */}
            <div className="flex gap-2">
              <div className="flex-1">
                <AppSelect
                  options={gearOptions}
                  value={selectedGearId}
                  onChange={setSelectedGearId}
                  placeholder="Cari / pilih alat cepat..."
                  formatOptionLabel={(opt) => {
                    const g = opt.gear;
                    if (!g) return opt.label;
                    const imgSrc = getImageUrl(g.image_url);
                    return (
                      <div className="flex items-center gap-2.5 py-0.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                          {imgSrc ? (
                            <img src={imgSrc} alt={g.name} className="w-full h-full object-cover" />
                          ) : (
                            <Tent className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{g.name}</p>
                          <p className="text-[11px] opacity-75">
                            Stok: {g.stock} • {formatRupiah(g.price_1_day)}/hari
                          </p>
                        </div>
                      </div>
                    );
                  }}
                />
              </div>
              <button
                type="button"
                onClick={addGearToCreate}
                className="px-4 h-10 rounded-[0.625rem] bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
              >
                + Tambah
              </button>
            </div>

            {/* POS Search & Group Filter */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={posSearch}
                  onChange={(e) => setPosSearch(e.target.value)}
                  placeholder="Filter daftar produk..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-[0.625rem] focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
              <AppSelect
                options={posGroupOptions}
                value={posGroupId}
                onChange={setPosGroupId}
                placeholder="Semua Group"
                isClearable
              />
            </div>

            {/* Visual POS Product Grid */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 max-h-[380px] overflow-y-auto">
              {filteredPosGears.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  Produk tidak ditemukan.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredPosGears.map((g) => {
                    const imgSrc = getImageUrl(g.image_url);
                    const calc = calculateOptimalPrice(g.price_1_day, g.pricing_tiers, createDuration);
                    const inCart = createForm.items.find((i) => Number(i.gear_id) === Number(g.id));

                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={g.stock <= 0}
                        onClick={() => addGearById(g.id)}
                        className={`text-left bg-white rounded-xl border p-2 flex flex-col gap-1.5 transition-all hover:shadow-md disabled:opacity-45 disabled:cursor-not-allowed ${
                          inCart
                            ? "border-emerald-500 ring-2 ring-emerald-500/20"
                            : "border-slate-200 hover:border-emerald-400"
                        }`}
                      >
                        <div className="aspect-[4/3] w-full rounded-lg bg-slate-100 relative overflow-hidden flex items-center justify-center">
                          {imgSrc ? (
                            <img src={imgSrc} alt={g.name} className="w-full h-full object-cover" />
                          ) : (
                            <Tent className="w-7 h-7 text-slate-300" />
                          )}
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-white/90 text-[10px] font-semibold text-slate-700">
                            {g.stock}
                          </span>
                          {inCart && (
                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                              {inCart.quantity}x
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                          {g.name}
                        </p>
                        <p className="text-xs font-bold text-emerald-700 mt-auto">
                          {calc.unitPrice === 0 ? "Gratis" : formatRupiah(calc.unitPrice)}
                          <span className="text-[10px] font-normal text-slate-400">
                            {" "}
                            /{createDuration}h
                          </span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Customer Info, Cart & Payment */}
          <div className="lg:col-span-5 flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Penyewa <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.customer_name}
                  onChange={(e) => setCreateForm({ ...createForm, customer_name: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  No. HP / WhatsApp <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={createForm.customer_phone}
                  onChange={(e) => setCreateForm({ ...createForm, customer_phone: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Ambil</label>
                <AppDatePicker
                  selected={createForm.start_date}
                  onChange={(d) => {
                    if (!d) return;
                    setCreateForm((prev) => ({
                      ...prev,
                      start_date: d,
                      end_date: prev.end_date <= d ? addDays(d, 1) : prev.end_date,
                    }));
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kembali ({createDuration} Hari)
                </label>
                <AppDatePicker
                  selected={createForm.end_date}
                  minDate={addDays(createForm.start_date || new Date(), 1)}
                  onChange={(d) => d && setCreateForm({ ...createForm, end_date: d })}
                />
              </div>
            </div>

            {/* Cart Items */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Daftar Sewa ({createSummary.items.length} item)
              </p>
              {createSummary.items.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">
                  Klik produk di sebelah kiri untuk menambahkan ke daftar sewa.
                </p>
              ) : (
                createSummary.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-slate-200 text-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{it.gear_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatRupiah(it.unit_price)} ({it.pricing_note})
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCreateForm((prev) => ({
                            ...prev,
                            items: prev.items
                              .map((item, i) =>
                                i === idx
                                  ? { ...item, quantity: (Number(item.quantity) || 1) - 1 }
                                  : item
                              )
                              .filter((item) => Number(item.quantity) > 0),
                          }))
                        }
                        className="w-6 h-6 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={it.quantity}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, "");
                          const qty = raw === "" ? "" : Number(raw);
                          setCreateForm((prev) => ({
                            ...prev,
                            items: prev.items.map((item, i) =>
                              i === idx ? { ...item, quantity: qty } : item
                            ),
                          }));
                        }}
                        onBlur={() => {
                          setCreateForm((prev) => ({
                            ...prev,
                            items: prev.items.map((item, i) =>
                              i === idx
                                ? { ...item, quantity: Math.max(1, Number(item.quantity) || 1) }
                                : item
                            ),
                          }));
                        }}
                        className="w-10 h-6 px-1 text-center border border-slate-200 rounded focus:outline-none focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCreateForm((prev) => ({
                            ...prev,
                            items: prev.items.map((item, i) =>
                              i === idx
                                ? { ...item, quantity: (Number(item.quantity) || 1) + 1 }
                                : item
                            ),
                          }))
                        }
                        className="w-6 h-6 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="font-bold text-emerald-700 w-20 text-right">
                      {formatRupiah(it.subtotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCreateForm((prev) => ({
                          ...prev,
                          items: prev.items.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <AppSelect
                  options={BOOKING_STATUS_OPTIONS.filter((o) => o.value !== "")}
                  value={createForm.status}
                  onChange={(val) => setCreateForm({ ...createForm, status: val })}
                  isSearchable={false}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pembayaran</label>
                <AppSelect
                  options={PAYMENT_STATUS_OPTIONS.filter((o) => o.value !== "")}
                  value={createForm.payment_status}
                  onChange={(val) => setCreateForm({ ...createForm, payment_status: val })}
                  isSearchable={false}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">DP</label>
                <CurrencyInput
                  value={createForm.dp_amount}
                  onChange={(val) => setCreateForm({ ...createForm, dp_amount: val })}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-auto">
              <div>
                <span className="text-xs text-slate-500">Total ({createDuration} Hari):</span>
                <p className="text-xl font-extrabold text-emerald-700">
                  {formatRupiah(createSummary.total)}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Menyimpan..." : "Simpan & Cetak"}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Booking Modal */}
      <Modal
        isOpen={Boolean(editingBooking)}
        onClose={() => setEditingBooking(null)}
        title={`Update Booking ${editingBooking?.booking_code || ""}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Status Sewa</label>
            <AppSelect
              options={BOOKING_STATUS_OPTIONS.filter((o) => o.value !== "")}
              value={editForm.status}
              onChange={(val) => setEditForm({ ...editForm, status: val })}
              isSearchable={false}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Status Pembayaran</label>
            <AppSelect
              options={PAYMENT_STATUS_OPTIONS.filter((o) => o.value !== "")}
              value={editForm.payment_status}
              onChange={(val) => setEditForm({ ...editForm, payment_status: val })}
              isSearchable={false}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nominal DP / Dibayar</label>
            <CurrencyInput
              value={editForm.dp_amount}
              onChange={(val) => setEditForm({ ...editForm, dp_amount: val })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
            <textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              className="w-full p-3 text-sm border border-slate-200 rounded-[0.625rem]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingBooking(null)}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Thermal Receipt Modal */}
      <ReceiptModal
        isOpen={Boolean(receiptBooking)}
        onClose={() => setReceiptBooking(null)}
        booking={receiptBooking}
        allowThermal={true}
      />
    </div>
  );
}
