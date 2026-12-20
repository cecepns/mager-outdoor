import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { useDebounce } from "@/hooks/useDebounce";
import Modal from "@/components/common/Modal";
import Pagination from "@/components/common/Pagination";
import { confirmToast } from "@/components/common/ConfirmToast";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

export default function GearGroupsPage() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: "", description: "" });

  const fetchGroups = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request({
        url: API_ENDPOINTS.GEAR_GROUPS.LIST,
        params: { page, limit, search: debouncedSearch },
      });
      setGroups(res.data || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, [page, limit, debouncedSearch]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({ name: "", description: "" });
    setIsModalOpen(true);
  };

  const openEditModal = (group) => {
    setEditing(group);
    setForm({ name: group.name, description: group.description || "" });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Nama group wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        await request({
          url: API_ENDPOINTS.GEAR_GROUPS.DETAIL(editing.id),
          method: "PUT",
          data: form,
        });
        toast.success("Group berhasil diperbarui");
      } else {
        await request({
          url: API_ENDPOINTS.GEAR_GROUPS.LIST,
          method: "POST",
          data: form,
        });
        toast.success("Group berhasil ditambahkan");
      }
      setIsModalOpen(false);
      fetchGroups();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (group) => {
    const ok = await confirmToast({
      title: "Hapus Group Produk",
      message: `Yakin ingin menghapus group "${group.name}"? Alat di dalamnya tetap aman dan hanya dilepas dari group ini.`,
    });
    if (!ok) return;
    try {
      await request({ url: API_ENDPOINTS.GEAR_GROUPS.DETAIL(group.id), method: "DELETE" });
      toast.success("Group berhasil dihapus");
      fetchGroups();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Group Produk</h2>
          <p className="text-sm text-slate-500">
            Kelompokkan produk (misal: Camp &amp; Tidur, Trekking) agar mudah difilter pelanggan
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tambah Group
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari group produk..."
            className="w-full h-10 pl-10 pr-4 text-sm bg-slate-50 border border-slate-200 rounded-[0.625rem] focus:outline-none focus:bg-white focus:border-emerald-600"
          />
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchGroups} />
        ) : groups.length === 0 ? (
          <EmptyState
            title="Belum ada group produk"
            description="Tambahkan group seperti Camp & Tidur atau Trekking untuk mengelompokkan alat."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 rounded-l-xl">Nama Group</th>
                    <th className="px-4 py-3">Deskripsi</th>
                    <th className="px-4 py-3 rounded-r-xl text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groups.map((g) => (
                    <tr key={g.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{g.name}</td>
                      <td className="px-4 py-3 text-slate-600">{g.description || "-"}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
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

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? "Edit Group Produk" : "Tambah Group Produk"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Group <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Contoh: Camp & Tidur"
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Deskripsi singkat group..."
              className="w-full p-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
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
              {submitting ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
