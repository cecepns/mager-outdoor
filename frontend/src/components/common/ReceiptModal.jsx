import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Bluetooth, Printer, CheckCircle2 } from "lucide-react";
import Modal from "@/components/common/Modal";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatDateID, formatRupiah } from "@/utils/formatters";
import {
  getConnectedPrinterName,
  isBluetoothSupported,
  printBookingThermalBluetooth,
} from "@/utils/thermalPrinter";

const DEFAULT_SETTINGS = {
  store_name: "MAGER OUTDOOR",
  store_tagline: "Rental Alat Camping & Outdoor",
  receipt_footer_1: "Terima kasih telah menyewa di Mager Outdoor!",
  receipt_footer_2: "Jaga alam, bawa pulang sampahmu.",
};

export default function ReceiptModal({ isOpen, onClose, booking, allowThermal = true }) {
  const [printing, setPrinting] = useState(false);
  const [printerName, setPrinterName] = useState(getConnectedPrinterName());
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  useEffect(() => {
    if (!isOpen) return;
    request({ url: API_ENDPOINTS.SETTINGS.GET })
      .then((res) => {
        if (res.data) setSettings({ ...DEFAULT_SETTINGS, ...res.data });
      })
      .catch(() => {});
  }, [isOpen]);

  if (!booking) return null;

  const handleBluetoothPrint = async () => {
    if (!isBluetoothSupported()) {
      toast.error("Browser tidak mendukung Web Bluetooth. Gunakan Chrome/Edge.");
      return;
    }
    setPrinting(true);
    try {
      await printBookingThermalBluetooth(booking, settings);
      setPrinterName(getConnectedPrinterName() || "Thermal Printer");
      toast.success("Struk berhasil dicetak ke printer thermal Bluetooth!");
    } catch (err) {
      if (err.name === "NotFoundError") {
        toast.error("Pemilihan printer Bluetooth dibatalkan");
      } else {
        toast.error(err.message || "Gagal mencetak ke printer Bluetooth");
      }
    } finally {
      setPrinting(false);
    }
  };

  const handleBrowserPrint = () => {
    window.print();
  };

  const sisa = Math.max(0, Number(booking.total_amount) - Number(booking.dp_amount || 0));

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Struk Transaksi Rental" maxWidth="max-w-lg">
      <div className="space-y-4">
        {/* Thermal Receipt Preview (58mm / 80mm style) */}
        <div
          id="thermal-receipt-preview"
          className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-5 font-mono text-xs text-slate-800 space-y-3 max-w-sm mx-auto"
        >
          <div className="flex flex-col items-center text-center border-b border-dashed border-slate-300 pb-3">
            <img src="/logo-black.png" alt={settings.store_name} className="h-10 object-contain mb-1.5" />
            {settings.store_tagline && (
              <p className="text-[11px] text-slate-500">{settings.store_tagline}</p>
            )}
          </div>

          <div className="space-y-1 border-b border-dashed border-slate-300 pb-3">
            <div className="flex justify-between">
              <span className="text-slate-500">Kode</span>
              <span className="font-bold">{booking.booking_code}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Penyewa</span>
              <span className="font-semibold">{booking.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">HP/WA</span>
              <span>{booking.customer_phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Ambil</span>
              <span>{formatDateID(booking.start_date)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kembali</span>
              <span>{formatDateID(booking.end_date)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Durasi</span>
              <span className="font-semibold">{booking.duration_days} Hari</span>
            </div>
          </div>

          <div className="space-y-2 border-b border-dashed border-slate-300 pb-3">
            {(booking.items || []).map((item, idx) => (
              <div key={idx} className="space-y-0.5">
                <p className="font-semibold text-slate-900">{item.gear_name}</p>
                <div className="flex justify-between text-slate-600">
                  <span>
                    {item.quantity}x @ {formatRupiah(item.unit_price)}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
                {item.pricing_note && (
                  <p className="text-[10px] text-emerald-700">({item.pricing_note})</p>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-sm font-bold text-slate-900">
              <span>TOTAL</span>
              <span>{formatRupiah(booking.total_amount)}</span>
            </div>
            {Number(booking.dp_amount) > 0 && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>DP Dibayar</span>
                  <span>{formatRupiah(booking.dp_amount)}</span>
                </div>
                <div className="flex justify-between font-semibold text-rose-600">
                  <span>Sisa</span>
                  <span>{formatRupiah(sisa)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-1">
              <span className="text-slate-500">Pembayaran</span>
              <span className="uppercase font-semibold">{booking.payment_status}</span>
            </div>
          </div>

          {(settings.receipt_footer_1 || settings.receipt_footer_2) && (
            <div className="text-center text-[11px] text-slate-500 pt-2 border-t border-dashed border-slate-300 space-y-0.5">
              {settings.receipt_footer_1 && <p>{settings.receipt_footer_1}</p>}
              {settings.receipt_footer_2 && <p>{settings.receipt_footer_2}</p>}
            </div>
          )}
        </div>

        {printerName && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Terhubung ke: {printerName}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1 max-w-sm mx-auto w-full">
          {allowThermal && (
            <button
              type="button"
              onClick={handleBluetoothPrint}
              disabled={printing}
              className="flex-1 whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <Bluetooth className="w-4 h-4 shrink-0" />
              {printing ? "Mencetak..." : "Cetak Bluetooth"}
            </button>
          )}
          <button
            type="button"
            onClick={handleBrowserPrint}
            className="flex-1 whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Printer className="w-4 h-4 shrink-0" />
            Print / PDF
          </button>
        </div>
      </div>
    </Modal>
  );
}
