import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Search, Pencil, Trash2, Tent, Upload, X } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatRupiah, getImageUrl } from "@/utils/formatters";
import { useDebounce } from "@/hooks/useDebounce";
import AppSelect from "@/components/common/AppSelect";
import CurrencyInput from "@/components/common/CurrencyInput";
import Modal from "@/components/common/Modal";
import Pagination from "@/components/common/Pagination";
import StatusBadge from "@/components/common/StatusBadge";
import { confirmToast } from "@/components/common/ConfirmToast";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

const STATUS_OPTIONS = [
  { value: "", label: "Semua Status" },
  { value: "available", label: "Tersedia" },
  { value: "maintenance", label: "Perawatan" },
  { value: "inactive", label: "Nonaktif" },
];

const FORM_STATUS_OPTIONS = STATUS_OPTIONS.filter((s) => s.value !== "");

export default function GearsPage() {
  const [gears, setGears] = useState([]);
  const [categories, setCategories] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [categoryId, setCategoryId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  const [form, setForm] = useState({
    category_id: "",
    group_id: "",
    name: "",
    description: "",
    stock: 1,
    price_1_day: "",
    status: "available",
    pricing_tiers: [
      { days: 2, label: "Paket 2 Hari", price: "" },
      { days: 7, label: "Paket 1 Minggu (7 Hari)", price: "" },
    ],
  });

  useEffect(() => {
    request({ url: API_ENDPOINTS.CATEGORIES.LIST, params: { limit: 100 } })
      .then((res) => setCategories(res.data || []))
      .catch(() => {});
    request({ url: API_ENDPOINTS.GEAR_GROUPS.LIST, params: { limit: 100 } })
      .then((res) => setGroups(res.data || []))
      .catch(() => {});
  }, []);

  const fetchGears = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request({
        url: API_ENDPOINTS.GEARS.LIST,
        params: {
          page,
          limit,
          search: debouncedSearch,
          category_id: categoryId || undefined,
          group_id: groupId || undefined,
          status: statusFilter || undefined,
        },
      });
      setGears(res.data || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGears();
  }, [page, limit, debouncedSearch, categoryId, groupId, statusFilter]);

  const categoryOptions = useMemo(
    () => [
      { value: "", label: "Semua Kategori" },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ],
    [categories]
  );

  const formCategoryOptions = useMemo(
    () => categories.map((c) => ({ value: c.id, label: c.name })),
    [categories]
  );

  const groupOptions = useMemo(
    () => [
      { value: "", label: "Semua Group" },
      ...groups.map((g) => ({ value: g.id, label: g.name })),
    ],
    [groups]
  );

  const formGroupOptions = useMemo(
    () => groups.map((g) => ({ value: g.id, label: g.name })),
    [groups]
  );

  const openCreateModal = () => {
    setEditing(null);
    setImageFile(null);
    setImagePreview("");
    setForm({
      category_id: categories[0]?.id || "",
      group_id: "",
      name: "",
      description: "",
      stock: 5,
      price_1_day: "",
      status: "available",
      pricing_tiers: [
        { days: 2, label: "Paket 2 Hari", price: "" },
        { days: 7, label: "Paket 1 Minggu (7 Hari)", price: "" },
      ],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (gear) => {
    setEditing(gear);
    setImageFile(null);
    setImagePreview(getImageUrl(gear.image_url) || "");
    const extraTiers = (gear.pricing_tiers || [])
      .filter((t) => Number(t.days) > 1)
      .map((t) => ({ days: t.days, label: t.label, price: Math.round(Number(t.price)) }));

    setForm({
      category_id: gear.category_id,
      group_id: gear.group_id || "",
      name: gear.name,
      description: gear.description || "",
      stock: gear.stock,
      price_1_day: Math.round(Number(gear.price_1_day)),
      status: gear.status,
      pricing_tiers: extraTiers,
    });
    setIsModalOpen(true);
  };

  const addTierRow = () => {
    setForm((prev) => ({
      ...prev,
      pricing_tiers: [...prev.pricing_tiers, { days: 3, label: "Paket 3 Hari", price: "" }],
    }));
  };

  const updateTierRow = (idx, field, value) => {
    setForm((prev) => ({
      ...prev,
      pricing_tiers: prev.pricing_tiers.map((t, i) => (i === idx ? { ...t, [field]: value } : t)),
    }));
  };

  const removeTierRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      pricing_tiers: prev.pricing_tiers.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.category_id || !form.price_1_day) {
      toast.error("Nama alat, kategori, dan harga 1 hari wajib diisi");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("category_id", form.category_id);
      fd.append("group_id", form.group_id || "");
      fd.append("name", form.name.trim());
      fd.append("description", form.description);
      fd.append("stock", form.stock);
      fd.append("price_1_day", form.price_1_day);
      fd.append("status", form.status);

      const validTiers = form.pricing_tiers
        .filter((t) => Number(t.days) > 1 && Number(t.price) > 0)
        .map((t) => ({
          days: Number(t.days),
          label: t.label?.trim() || `Paket ${t.days} Hari`,
          price: Number(t.price),
        }));
      fd.append("pricing_tiers", JSON.stringify(validTiers));

      if (imageFile) {
        fd.append("image", imageFile);
      }

      if (editing) {
        await request({
          url: API_ENDPOINTS.GEARS.DETAIL(editing.id),
          method: "PUT",
          data: fd,
        });
        toast.success("Alat camping berhasil diperbarui");
      } else {
        await request({
          url: API_ENDPOINTS.GEARS.LIST,
          method: "POST",
          data: fd,
        });
        toast.success("Alat camping berhasil ditambahkan");
      }
      setIsModalOpen(false);
      fetchGears();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (gear) => {
    const ok = await confirmToast({
      title: "Hapus Alat Camping",
      message: `Yakin ingin menghapus "${gear.name}"?`,
    });
    if (!ok) return;
    try {
      await request({ url: API_ENDPOINTS.GEARS.DETAIL(gear.id), method: "DELETE" });
      toast.success("Alat berhasil dihapus");
      fetchGears();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Alat Camping &amp; Harga Sewa</h2>
          <p className="text-sm text-slate-500">
            Atur stok alat dan paket harga dinamis (1 hari, 2 hari, 1 minggu, dst)
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tambah Alat
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama alat..."
              className="w-full h-10 pl-10 pr-4 text-sm bg-slate-50 border border-slate-200 rounded-[0.625rem] focus:outline-none focus:bg-white focus:border-emerald-600"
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
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              placeholder="Status"
              isSearchable={false}
            />
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchGears} />
        ) : gears.length === 0 ? (
          <EmptyState title="Belum ada alat" description="Tambahkan alat camping baru." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 rounded-l-xl">Alat</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Stok</th>
                    <th className="px-4 py-3">Paket Harga Dinamis</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 rounded-r-xl text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gears.map((g) => {
                    const imgSrc = getImageUrl(g.image_url);
                    return (
                      <tr key={g.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                              {imgSrc ? (
                                <img src={imgSrc} alt={g.name} className="w-full h-full object-cover" />
                              ) : (
                                <Tent className="w-5 h-5 text-slate-400" />
                              )}
                            </div>
                            <span className="font-semibold text-slate-900">{g.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <div>{g.category_name}</div>
                          {g.group_name && (
                            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[11px] font-medium">
                              {g.group_name}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{g.stock} unit</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs font-medium">
                              1h: {formatRupiah(g.price_1_day)}
                            </span>
                            {(g.pricing_tiers || [])
                              .filter((t) => Number(t.days) > 1)
                              .map((t) => (
                                <span
                                  key={t.id || t.days}
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-xs font-medium"
                                >
                                  {t.days}h: {formatRupiah(t.price)}
                                </span>
                              ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={g.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(g)}
                              className="p-2 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                              title="Edit"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(g)}
                              className="p-2 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? "Edit Alat Camping" : "Tambah Alat Camping"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Alat <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Tenda Dome 4 Orang"
                className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kategori <span className="text-rose-500">*</span>
              </label>
              <AppSelect
                options={formCategoryOptions}
                value={form.category_id}
                onChange={(val) => setForm({ ...form, category_id: val })}
                placeholder="Pilih kategori"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Group Produk (Opsional)
              </label>
              <AppSelect
                options={formGroupOptions}
                value={form.group_id}
                onChange={(val) => setForm({ ...form, group_id: val })}
                placeholder="Pilih group produk..."
                isClearable
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Harga Sewa 1 Hari <span className="text-rose-500">*</span>
              </label>
              <CurrencyInput
                required
                value={form.price_1_day}
                onChange={(val) => setForm({ ...form, price_1_day: val })}
                placeholder="50.000"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stok Unit</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <AppSelect
                  options={FORM_STATUS_OPTIONS}
                  value={form.status}
                  onChange={(val) => setForm({ ...form, status: val })}
                  isSearchable={false}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Spesifikasi dan kelengkapan alat..."
              className="w-full p-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>

          {/* Dynamic Pricing Tiers */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase">
                  Paket Harga Dinamis (2 Hari, 1 Minggu, dst)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Sistem otomatis memilih kombinasi paket termurah saat customer memilih tanggal
                </p>
              </div>
              <button
                type="button"
                onClick={addTierRow}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Tambah Paket
              </button>
            </div>

            {form.pricing_tiers.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Belum ada paket tambahan (menggunakan tarif 1 hari × jumlah hari).
              </p>
            ) : (
              <div className="space-y-2.5 sm:space-y-2">
                {form.pricing_tiers.map((tier, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-white sm:bg-transparent p-2.5 sm:p-0 rounded-xl border border-slate-200 sm:border-0"
                  >
                    <div className="col-span-4 sm:col-span-2">
                      <input
                        type="number"
                        min={2}
                        value={tier.days}
                        onChange={(e) => updateTierRow(idx, "days", e.target.value)}
                        placeholder="Hari"
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="col-span-7 sm:col-span-5">
                      <input
                        type="text"
                        value={tier.label}
                        onChange={(e) => updateTierRow(idx, "label", e.target.value)}
                        placeholder="Label paket"
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="col-span-1 sm:order-last flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeTierRow(idx)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="col-span-12 sm:col-span-4">
                      <CurrencyInput
                        size="sm"
                        value={tier.price}
                        onChange={(val) => updateTierRow(idx, "price", val)}
                        placeholder="95.000"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Image Upload */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Foto Alat</label>
            <div className="flex items-center gap-4">
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200"
                />
              )}
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4" />
                Pilih Gambar
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setImageFile(file);
                      setImagePreview(URL.createObjectURL(file));
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : "Simpan Alat"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
