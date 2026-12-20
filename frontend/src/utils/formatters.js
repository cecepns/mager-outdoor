import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export const formatRupiah = (amount) => {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
};

export const formatDateID = (dateInput, pattern = "dd MMM yyyy") => {
  if (!dateInput) return "-";
  try {
    const d = typeof dateInput === "string" ? parseISO(dateInput) : dateInput;
    return format(d, pattern, { locale: idLocale });
  } catch {
    return String(dateInput);
  }
};

export const toISODate = (dateObj) => {
  if (!dateObj) return "";
  return format(dateObj, "yyyy-MM-dd");
};

export const calcDurationDays = (startDate, endDate) => {
  if (!startDate || !endDate) return 1;
  const start = typeof startDate === "string" ? parseISO(startDate) : startDate;
  const end = typeof endDate === "string" ? parseISO(endDate) : endDate;
  const diff = differenceInCalendarDays(end, start);
  return Math.max(1, diff);
};

export const getImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http")) return imagePath;
  const base = import.meta.env.VITE_ASSET_URL || "https://api.kingcreativestudio.my.id/mager-outdoor";
  return `${base}${imagePath}`;
};

/**
 * Client-side mirror of dynamic pricing engine for instant UI calculation.
 */
export const calculateOptimalPrice = (price1Day, tiers, durationDays) => {
  const days = Math.max(1, Number(durationDays) || 1);
  const base1Day = Number(price1Day) || 0;

  const optionsMap = new Map();
  if (base1Day > 0) {
    optionsMap.set(1, { days: 1, label: "1 Hari", price: base1Day });
  }
  for (const t of tiers || []) {
    const d = Number(t.days);
    const p = Number(t.price);
    if (d >= 1 && p > 0) {
      const existing = optionsMap.get(d);
      if (!existing || p < existing.price) {
        optionsMap.set(d, {
          days: d,
          label: t.label || (d === 7 ? "Paket 1 Minggu (7 Hari)" : `Paket ${d} Hari`),
          price: p,
        });
      }
    }
  }

  const options = Array.from(optionsMap.values()).sort((a, b) => a.days - b.days);
  if (options.length === 0) {
    return { unitPrice: 0, normalPrice: 0, savings: 0, pricingNote: "Gratis" };
  }

  if (!optionsMap.has(1)) {
    const smallest = options[0];
    options.unshift({ days: 1, label: "1 Hari", price: Math.round(smallest.price / smallest.days) });
  }

  const dp = new Array(days + 1).fill(Infinity);
  const choice = new Array(days + 1).fill(null);
  dp[0] = 0;

  for (let d = 1; d <= days; d++) {
    for (const opt of options) {
      if (opt.days <= d && dp[d - opt.days] + opt.price < dp[d]) {
        dp[d] = dp[d - opt.days] + opt.price;
        choice[d] = opt;
      }
    }
  }

  const counts = new Map();
  let cur = days;
  while (cur > 0 && choice[cur]) {
    const opt = choice[cur];
    counts.set(opt.label, (counts.get(opt.label) || 0) + 1);
    cur -= opt.days;
  }

  const parts = [];
  for (const [label, count] of counts.entries()) {
    parts.push(`${count}x ${label}`);
  }

  const unitPrice = dp[days];
  const normalPrice = (optionsMap.get(1)?.price || base1Day) * days;
  const savings = Math.max(0, normalPrice - unitPrice);

  return {
    unitPrice,
    normalPrice,
    savings,
    pricingNote: parts.join(" + "),
  };
};
