import ReceiptPrinterEncoder from "@point-of-sale/receipt-printer-encoder";
import { formatDateID, formatRupiah } from "@/utils/formatters";

// Common Bluetooth Serial / ESC-POS Printer GATT Service & Characteristic UUIDs
const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
];

let cachedDevice = null;
let cachedCharacteristic = null;

export const isBluetoothSupported = () => {
  return typeof navigator !== "undefined" && Boolean(navigator.bluetooth);
};

export const getConnectedPrinterName = () => {
  return cachedDevice?.gatt?.connected ? cachedDevice.name || "Thermal Printer" : null;
};

export const connectBluetoothPrinter = async () => {
  if (!isBluetoothSupported()) {
    throw new Error(
      "Browser ini tidak mendukung Web Bluetooth. Gunakan Google Chrome / Edge di Desktop atau Android."
    );
  }

  if (cachedDevice?.gatt?.connected && cachedCharacteristic) {
    return { device: cachedDevice, characteristic: cachedCharacteristic };
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICES,
  });

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let writableChar = null;
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties.write || ch.properties.writeWithoutResponse) {
        writableChar = ch;
        break;
      }
    }
    if (writableChar) break;
  }

  if (!writableChar) {
    throw new Error("Characteristic printer yang dapat ditulis tidak ditemukan.");
  }

  cachedDevice = device;
  cachedCharacteristic = writableChar;

  device.addEventListener("gattserverdisconnected", () => {
    cachedCharacteristic = null;
  });

  return { device, characteristic: writableChar };
};

const loadReceiptLogoCanvas = (targetWidth = 192, targetHeight = 120) => {
  return new Promise((resolve) => {
    if (typeof Image === "undefined" || typeof document === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        resolve(canvas);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = "/logo-black.png";
  });
};

export const encodeBookingReceipt = async (booking, settings = {}) => {
  const storeName = settings.store_name || "MAGER OUTDOOR";
  const storeTagline = settings.store_tagline || "Rental Alat Camping & Outdoor";
  const footer1 = settings.receipt_footer_1 ?? "Terima kasih telah menyewa di Mager Outdoor!";
  const footer2 = settings.receipt_footer_2 ?? "Jaga alam, bawa pulang sampahmu.";

  const logoCanvas = await loadReceiptLogoCanvas(192, 120);

  const encoder = new ReceiptPrinterEncoder({
    language: "esc-pos",
    columns: 32,
  });

  encoder.initialize().align("center");

  if (logoCanvas) {
    encoder.image(logoCanvas, 192, 120, "threshold").newline();
  } else {
    encoder.bold(true).size("double").line(storeName).size("normal").bold(false);
  }

  encoder
    .line(storeTagline)
    .line("--------------------------------")
    .align("left")
    .line(`Kode   : ${booking.booking_code}`)
    .line(`Nama   : ${booking.customer_name}`)
    .line(`HP/WA  : ${booking.customer_phone}`)
    .line(`Ambil  : ${formatDateID(booking.start_date)}`)
    .line(`Kembali: ${formatDateID(booking.end_date)}`)
    .line(`Durasi : ${booking.duration_days} Hari`)
    .line("--------------------------------");

  for (const item of booking.items || []) {
    encoder.bold(true).line(item.gear_name).bold(false);
    encoder.line(`  ${item.quantity}x @ ${formatRupiah(item.unit_price)}`);
    if (item.pricing_note) {
      encoder.line(`  (${item.pricing_note})`);
    }
    encoder.align("right").line(formatRupiah(item.subtotal)).align("left");
  }

  encoder
    .line("--------------------------------")
    .bold(true)
    .line(`TOTAL  : ${formatRupiah(booking.total_amount)}`)
    .bold(false);

  if (Number(booking.dp_amount) > 0) {
    const sisa = Math.max(0, Number(booking.total_amount) - Number(booking.dp_amount));
    encoder.line(`DP     : ${formatRupiah(booking.dp_amount)}`);
    encoder.line(`SISA   : ${formatRupiah(sisa)}`);
  }

  encoder
    .line(`Bayar  : ${String(booking.payment_status || "unpaid").toUpperCase()}`)
    .line(`Status : ${String(booking.status || "pending").toUpperCase()}`)
    .line("--------------------------------")
    .align("center");

  if (footer1) encoder.line(footer1);
  if (footer2) encoder.line(footer2);

  encoder.newline().newline().newline().cut();

  return encoder.encode();
};

export const printBookingThermalBluetooth = async (booking, settings = {}) => {
  const { characteristic } = await connectBluetoothPrinter();
  const data = await encodeBookingReceipt(booking, settings);

  // Send in 100-byte chunks to avoid BLE MTU overflow
  const chunkSize = 100;
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, i + chunkSize);
    if (characteristic.properties.writeWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 30));
  }

  return true;
};
