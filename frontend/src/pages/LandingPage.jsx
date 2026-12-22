import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { addDays } from "date-fns";
import {
  Search,
  ShoppingBag,
  Tent,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  PackageSearch,
} from "lucide-react";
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
import AppDatePicker from "@/components/common/AppDatePicker";
import Modal from "@/components/common/Modal";
import Pagination from "@/components/common/Pagination";
import StatusBadge from "@/components/common/StatusBadge";
import ReceiptModal from "@/components/common/ReceiptModal";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

const SORT_OPTIONS = [
  { value: "created_at:desc", label: "Terbaru" },
  { value: "price_1_day:asc", label: "Harga Termurah" },
  { value: "price_1_day:desc", label: "Harga Termahal" },
  { value: "name:asc", label: "Nama A-Z" },
];

export default function LandingPage() {
  const [gears, setGears] = useState([]);
  const [categories, setCategories] = useState([]);
  const [gearGroups, setGearGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [categoryId, setCategoryId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [sortOption, setSortOption] = useState("created_at:desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });

  // Rental dates
  const [startDate, setStartDate] = useState(() => new Date());
  const [endDate, setEndDate] = useState(() => addDays(new Date(), 2));

  // Cart & Modals
  const [cart, setCart] = useState([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isTrackOpen, setIsTrackOpen] = useState(false);
  const [trackCode, setTrackCode] = useState("");
  const [trackedBooking, setTrackedBooking] = useState(null);
  const [trackLoading, setTrackLoading] = useState(false);

  const [createdBooking, setCreatedBooking] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    customer_id_number: "",
    notes: "",
  });

  const durationDays = useMemo(
    () => calcDurationDays(startDate, endDate),
    [startDate, endDate]
  );

  // Fetch categories & groups once
  useEffect(() => {
    request({ url: API_ENDPOINTS.CATEGORIES.LIST, params: { limit: 100 } })
      .then((res) => setCategories(res.data || []))
      .catch(() => {});
    request({ url: API_ENDPOINTS.GEAR_GROUPS.LIST, params: { limit: 100 } })
      .then((res) => setGearGroups(res.data || []))
      .catch(() => {});
  }, []);

  // Fetch gears
  const fetchGears = async () => {
    setLoading(true);
    setError("");
    try {
      const [sortBy, sortOrder] = sortOption.split(":");
      const res = await request({
        url: API_ENDPOINTS.GEARS.LIST,
        params: {
          page,
          limit,
          search: debouncedSearch,
          category_id: categoryId || undefined,
          group_id: groupId || undefined,
          status: "available",
          sortBy,
          sortOrder,
        },
      });
      setGears(res.data || []);
      setPagination(res.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGears();
  }, [page, limit, debouncedSearch, categoryId, groupId, sortOption]);

  const categoryOptions = useMemo(
    () => [
      { value: "", label: "Semua Kategori" },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ],
    [categories]
  );

  const groupOptions = useMemo(
    () => [
      { value: "", label: "Semua Group" },
      ...gearGroups.map((g) => ({ value: g.id, label: g.name })),
    ],
    [gearGroups]
  );

  const groupedGears = useMemo(() => {
    const map = new Map();
    for (const gear of gears) {
      const groupName = gear.group_name || gear.category_name || "Lainnya";
      if (!map.has(groupName)) map.set(groupName, []);
      map.get(groupName).push(gear);
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [gears]);

  const applyDurationPreset = (days) => {
    const base = startDate || new Date();
    setStartDate(base);
    setEndDate(addDays(base, days));
  };

  const addToCart = (gear) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.gear.id === gear.id);
      if (existing) {
        if (existing.quantity >= gear.stock) {
          toast.error(`Maksimal stok ${gear.name} adalah ${gear.stock} unit`);
          return prev;
        }
        return prev.map((item) =>
          item.gear.id === gear.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      toast.success(`${gear.name} ditambahkan ke keranjang`);
      return [...prev, { gear, quantity: 1 }];
    });
  };

  const updateCartQty = (gearId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.gear.id !== gearId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty > item.gear.stock) {
            toast.error(`Stok tersedia hanya ${item.gear.stock} unit`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const cartSummary = useMemo(() => {
    let total = 0;
    let totalSavings = 0;
    let totalUnits = 0;

    const items = cart.map(({ gear, quantity }) => {
      const calc = calculateOptimalPrice(gear.price_1_day, gear.pricing_tiers, durationDays);
      const subtotal = calc.unitPrice * quantity;
      total += subtotal;
      totalSavings += calc.savings * quantity;
      totalUnits += quantity;
      return {
        gear,
        quantity,
        ...calc,
        subtotal,
      };
    });

    return { items, total, totalSavings, totalUnits };
  }, [cart, durationDays]);

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    if (!customerForm.customer_name.trim() || !customerForm.customer_phone.trim()) {
      toast.error("Nama lengkap dan No HP/WhatsApp wajib diisi");
      return;
    }
    if (cart.length === 0) {
      toast.error("Keranjang masih kosong");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...customerForm,
        start_date: toISODate(startDate),
        end_date: toISODate(endDate),
        items: cart.map((c) => ({ gear_id: c.gear.id, quantity: c.quantity })),
      };
      const res = await request({
        url: API_ENDPOINTS.BOOKINGS.LIST,
        method: "POST",
        data: payload,
      });
      toast.success(`Booking berhasil! Kode: ${res.data.booking_code}`);
      setCart([]);
      setCustomerForm({
        customer_name: "",
        customer_phone: "",
        customer_email: "",
        customer_id_number: "",
        notes: "",
      });
      setIsCheckoutOpen(false);
      setCreatedBooking(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackBooking = async (e) => {
    e.preventDefault();
    if (!trackCode.trim()) {
      toast.error("Masukkan kode booking");
      return;
    }
    setTrackLoading(true);
    setTrackedBooking(null);
    try {
      const res = await request({ url: API_ENDPOINTS.BOOKINGS.TRACK(trackCode.trim()) });
      setTrackedBooking(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTrackLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Navbar */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-3">
            <img src="/logo-white.png" alt="Mager Outdoor" className="h-9 object-contain" />
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsTrackOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <PackageSearch className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">Cek Booking</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Keranjang</span>
              {cartSummary.totalUnits > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-white text-emerald-700">
                  {cartSummary.totalUnits}
                </span>
              )}
            </button>

            <Link
              to="/admin/login"
              className="px-3 py-2 text-xs sm:text-sm font-medium rounded-xl border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
            >
              Login
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="bg-slate-900 text-white pt-10 pb-14 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
              Rental Alat Camping &amp; Gunung
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-xl leading-relaxed">
              Cek ketersediaan stok, pilih tanggal ambil dan kembali, lalu booking perlengkapan camp langsung dari katalog.
            </p>
          </div>

          {/* Date Selector Card */}
          <div className="lg:col-span-5 bg-white text-slate-900 rounded-2xl p-5 sm:p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-900">Atur Tanggal Sewa</h2>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                Durasi: {durationDays} Hari
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Ambil</label>
                <AppDatePicker
                  selected={startDate}
                  minDate={new Date()}
                  onChange={(date) => {
                    if (!date) return;
                    setStartDate(date);
                    if (endDate <= date) setEndDate(addDays(date, 1));
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Kembali</label>
                <AppDatePicker
                  selected={endDate}
                  minDate={addDays(startDate || new Date(), 1)}
                  onChange={(date) => date && setEndDate(date)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-500">Pilih Cepat Paket Durasi:</span>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { days: 1, label: "1 Hari" },
                  { days: 2, label: "2 Hari" },
                  { days: 3, label: "3 Hari" },
                  { days: 7, label: "1 Minggu" },
                ].map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => applyDurationPreset(preset.days)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-colors ${
                      durationDays === preset.days
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari tenda, carrier, sleeping bag..."
              className="w-full h-10 pl-10 pr-4 text-sm bg-slate-50 border border-slate-200 rounded-[0.625rem] focus:outline-none focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          <div className="md:col-span-3">
            <AppSelect
              options={groupOptions}
              value={groupId}
              onChange={(val) => {
                setGroupId(val);
                setPage(1);
              }}
              placeholder="Semua Group"
              isClearable
            />
          </div>

          <div className="md:col-span-3">
            <AppSelect
              options={categoryOptions}
              value={categoryId}
              onChange={(val) => {
                setCategoryId(val);
                setPage(1);
              }}
              placeholder="Semua Kategori"
              isClearable
            />
          </div>

          <div className="md:col-span-2">
            <AppSelect
              options={SORT_OPTIONS}
              value={sortOption}
              onChange={(val) => setSortOption(val || "created_at:desc")}
              isSearchable={false}
            />
          </div>
        </div>

        {/* Quick Group Tabs */}
        {gearGroups.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setGroupId("");
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                !groupId
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              Semua Group
            </button>
            {gearGroups.map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => {
                  setGroupId(grp.id);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  String(groupId) === String(grp.id)
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {grp.name}
              </button>
            ))}
          </div>
        )}

        {/* Gear Grid (Grouped by Category) */}
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchGears} />
        ) : gears.length === 0 ? (
          <EmptyState
            title="Alat tidak ditemukan"
            description="Coba ubah kata kunci pencarian atau filter kategori."
          />
        ) : (
          <div className="space-y-8">
            {groupedGears.map((group) => (
              <section key={group.name} className="space-y-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 uppercase tracking-wide">
                    {group.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-700 text-xs font-semibold">
                    {group.items.length} alat
                  </span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {group.items.map((gear) => {
                    const calc = calculateOptimalPrice(
                      gear.price_1_day,
                      gear.pricing_tiers,
                      durationDays
                    );
                    const inCart = cart.find((c) => c.gear.id === gear.id);
                    const imgSrc = getImageUrl(gear.image_url);

                    return (
                      <div
                        key={gear.id}
                        className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col hover:shadow-lg transition-shadow"
                      >
                        <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden flex items-center justify-center">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={gear.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Tent className="w-14 h-14 text-slate-300" />
                          )}
                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/75 backdrop-blur-sm text-white text-[11px] font-medium">
                            {gear.category_name}
                          </span>
                          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-white/90 text-slate-800 text-[11px] font-semibold">
                            Stok: {gear.stock}
                          </span>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                          <div>
                            <h3 className="font-bold text-slate-900 line-clamp-2">{gear.name}</h3>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                              {gear.description || "Peralatan outdoor siap pakai."}
                            </p>
                          </div>

                          {/* Dynamic Pricing Display */}
                          <div className="bg-slate-50 rounded-xl p-3 space-y-1.5 border border-slate-100">
                            <div className="flex items-baseline justify-between">
                              <span className="text-xs text-slate-500">
                                Total {durationDays} Hari:
                              </span>
                              {calc.savings > 0 && (
                                <span className="text-[11px] line-through text-slate-400">
                                  {formatRupiah(calc.normalPrice)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-lg font-extrabold text-emerald-700">
                                {calc.unitPrice === 0 ? "Gratis" : formatRupiah(calc.unitPrice)}
                              </span>
                              {calc.savings > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                  Hemat {formatRupiah(calc.savings)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">{calc.pricingNote}</p>
                          </div>

                          {inCart ? (
                            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-1.5">
                              <button
                                type="button"
                                onClick={() => updateCartQty(gear.id, -1)}
                                className="w-8 h-8 rounded-lg bg-white text-emerald-700 flex items-center justify-center shadow-sm hover:bg-emerald-100"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="text-sm font-bold text-emerald-900">
                                {inCart.quantity} di keranjang
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(gear.id, 1)}
                                className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm hover:bg-emerald-700"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={gear.stock <= 0}
                              onClick={() => addToCart(gear)}
                              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <Plus className="w-4 h-4" />
                              {gear.stock > 0 ? "Pilih Alat" : "Stok Habis"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            <div className="bg-white p-4 rounded-2xl border border-slate-200">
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
            </div>
          </div>
        )}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {cartSummary.totalUnits > 0 && (
        <div className="sticky bottom-3 sm:bottom-4 z-30 max-w-4xl w-full mx-auto px-3 sm:px-4">
          <div className="bg-slate-900 text-white rounded-2xl p-3.5 sm:p-4 shadow-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-slate-300 truncate">
                {cartSummary.totalUnits} unit • {durationDays} Hari ({formatDateID(startDate, "dd MMM")} -{" "}
                {formatDateID(endDate, "dd MMM yyyy")})
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-extrabold text-emerald-400">
                  {formatRupiah(cartSummary.total)}
                </span>
                {cartSummary.totalSavings > 0 && (
                  <span className="whitespace-nowrap text-xs font-medium text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-md">
                    Hemat {formatRupiah(cartSummary.totalSavings)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors"
            >
              Booking Sekarang
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-8 px-4 mt-12 border-t border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <img src="/logo-white.png" alt="Mager Outdoor" className="h-7 object-contain opacity-90" />
          <p className="text-xs text-center sm:text-right">
            © {new Date().getFullYear()} Mager Outdoor Rental Alat Camping. All rights reserved.
          </p>
        </div>
      </footer>

      {/* Checkout Booking Modal */}
      <Modal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        title="Form Booking Rental"
        maxWidth="max-w-2xl"
      >
        {cart.length === 0 ? (
          <EmptyState
            title="Keranjang masih kosong"
            description="Pilih alat camping terlebih dahulu dari katalog untuk melanjutkan booking."
          />
        ) : (
          <form onSubmit={handleCheckoutSubmit} className="space-y-5">
            {/* Selected Dates Summary */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="text-emerald-800 font-medium">Periode Sewa: </span>
                <strong className="text-emerald-950">
                  {formatDateID(startDate)} s/d {formatDateID(endDate)}
                </strong>
              </div>
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                {durationDays} Hari
              </span>
            </div>

            {/* Cart Items */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {cartSummary.items.map((item) => (
                <div
                  key={item.gear.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-slate-900 truncate">{item.gear.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatRupiah(item.unitPrice)} / unit ({item.pricingNote})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.gear.id, -1)}
                      className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.gear.id, 1)}
                      className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.gear.id, -item.quantity)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Customer Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerForm.customer_name}
                  onChange={(e) =>
                    setCustomerForm({ ...customerForm, customer_name: e.target.value })
                  }
                  placeholder="Contoh: Andi Pratama"
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  No. HP / WhatsApp <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={customerForm.customer_phone}
                  onChange={(e) =>
                    setCustomerForm({ ...customerForm, customer_phone: e.target.value })
                  }
                  placeholder="0812xxxxxxxx"
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  value={customerForm.customer_email}
                  onChange={(e) =>
                    setCustomerForm({ ...customerForm, customer_email: e.target.value })
                  }
                  placeholder="email@contoh.com"
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  No. KTP / SIM (Jaminan)
                </label>
                <input
                  type="text"
                  value={customerForm.customer_id_number}
                  onChange={(e) =>
                    setCustomerForm({ ...customerForm, customer_id_number: e.target.value })
                  }
                  placeholder="3273xxxxxxxxxxxx"
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
              <textarea
                rows={2}
                value={customerForm.notes}
                onChange={(e) => setCustomerForm({ ...customerForm, notes: e.target.value })}
                placeholder="Jam pengambilan, request khusus, dll."
                className="w-full p-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Total Estimasi Sewa</p>
                <p className="text-xl font-extrabold text-emerald-700">
                  {formatRupiah(cartSummary.total)}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-50 transition-colors"
              >
                {submitting ? "Memproses..." : "Konfirmasi Booking"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Track Booking Modal */}
      <Modal
        isOpen={isTrackOpen}
        onClose={() => setIsTrackOpen(false)}
        title="Cek Status Booking"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleTrackBooking} className="flex gap-2 mb-4">
          <input
            type="text"
            value={trackCode}
            onChange={(e) => setTrackCode(e.target.value)}
            placeholder="Masukkan kode booking (cth: MGR-20261220-001)"
            className="flex-1 h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={trackLoading}
            className="px-4 h-10 rounded-[0.625rem] bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {trackLoading ? "..." : "Cek"}
          </button>
        </form>

        {trackedBooking && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900">{trackedBooking.booking_code}</span>
              <div className="flex gap-1.5">
                <StatusBadge status={trackedBooking.status} />
                <StatusBadge status={trackedBooking.payment_status} />
              </div>
            </div>
            <p className="text-xs text-slate-600">
              Penyewa: <strong>{trackedBooking.customer_name}</strong> •{" "}
              {formatDateID(trackedBooking.start_date)} s/d {formatDateID(trackedBooking.end_date)} (
              {trackedBooking.duration_days} Hari)
            </p>
            <div className="border-t border-slate-200 pt-2 space-y-1">
              {(trackedBooking.items || []).map((it, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span>
                    {it.quantity}x {it.gear_name}
                  </span>
                  <span className="font-semibold">{formatRupiah(it.subtotal)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-200 pt-2 flex justify-between font-bold">
              <span>Total</span>
              <span className="text-emerald-700">{formatRupiah(trackedBooking.total_amount)}</span>
            </div>
          </div>
        )}
      </Modal>

      {/* Receipt Modal after successful booking */}
      <ReceiptModal
        isOpen={Boolean(createdBooking)}
        onClose={() => setCreatedBooking(null)}
        booking={createdBooking}
        allowThermal={false}
      />
    </div>
  );
}
