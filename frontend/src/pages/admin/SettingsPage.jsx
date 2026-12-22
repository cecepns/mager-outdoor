import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { ErrorState, LoadingSkeleton } from "@/components/common/StateViews";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    store_name: "MAGER OUTDOOR",
    store_tagline: "Rental Alat Camping & Outdoor",
    receipt_footer_1: "Terima kasih telah menyewa di Mager Outdoor!",
    receipt_footer_2: "Jaga alam, bawa pulang sampahmu.",
  });

  const fetchSettings = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request({ url: API_ENDPOINTS.SETTINGS.GET });
      if (res.data) {
        setForm((prev) => ({ ...prev, ...res.data }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request({
        url: API_ENDPOINTS.SETTINGS.UPDATE,
        method: "PUT",
        data: form,
      });
      toast.success("Pengaturan struk berhasil disimpan");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={fetchSettings} />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Pengaturan Struk</h2>
        <p className="text-sm text-slate-500">
          Ubah teks header dan footer yang tampil di preview struk maupun cetak thermal Bluetooth
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Toko (Untuk Cetak Thermal)
            </label>
            <input
              type="text"
              value={form.store_name}
              onChange={(e) => setForm({ ...form, store_name: e.target.value })}
              placeholder="MAGER OUTDOOR"
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subjudul / Tagline Struk
            </label>
            <input
              type="text"
              value={form.store_tagline}
              onChange={(e) => setForm({ ...form, store_tagline: e.target.value })}
              placeholder="Rental Alat Camping & Outdoor"
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Teks Footer Baris 1
            </label>
            <input
              type="text"
              value={form.receipt_footer_1}
              onChange={(e) => setForm({ ...form, receipt_footer_1: e.target.value })}
              placeholder="Terima kasih telah menyewa di Mager Outdoor!"
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Teks Footer Baris 2
            </label>
            <input
              type="text"
              value={form.receipt_footer_2}
              onChange={(e) => setForm({ ...form, receipt_footer_2: e.target.value })}
              placeholder="Jaga alam, bawa pulang sampahmu."
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </div>
        </form>

        {/* Live Preview */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Preview Tampilan Struk</h3>
          <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-5 font-mono text-xs text-slate-800 space-y-3 max-w-xs mx-auto">
            <div className="flex flex-col items-center text-center border-b border-dashed border-slate-300 pb-3">
              <img src="/logo-black.png" alt={form.store_name} className="h-9 object-contain mb-1.5" />
              {form.store_tagline && (
                <p className="text-[11px] text-slate-500">{form.store_tagline}</p>
              )}
            </div>

            <div className="space-y-1 text-[11px] text-slate-500 border-b border-dashed border-slate-300 pb-3">
              <div className="flex justify-between">
                <span>Kode</span>
                <span className="font-bold text-slate-800">MGR-20261220-001</span>
              </div>
              <div className="flex justify-between">
                <span>TOTAL</span>
                <span className="font-bold text-slate-900">Rp 175.000</span>
              </div>
            </div>

            {(form.receipt_footer_1 || form.receipt_footer_2) && (
              <div className="text-center text-[11px] text-slate-500 space-y-0.5">
                {form.receipt_footer_1 && <p>{form.receipt_footer_1}</p>}
                {form.receipt_footer_2 && <p>{form.receipt_footer_2}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
