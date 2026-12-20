export default function CurrencyInput({
  value,
  onChange,
  placeholder = "0",
  required = false,
  disabled = false,
  className = "",
  size = "md",
}) {
  const numericVal =
    value === "" || value === null || value === undefined
      ? ""
      : Math.round(Number(value));

  const displayValue =
    numericVal === "" || Number.isNaN(numericVal)
      ? ""
      : new Intl.NumberFormat("id-ID").format(numericVal);

  const handleChange = (e) => {
    const raw = e.target.value.replace(/\D/g, "");
    onChange(raw === "" ? "" : Number(raw));
  };

  const heightClass = size === "sm" ? "h-9 text-xs" : "h-10 text-sm";

  return (
    <div className={`relative ${className}`}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium text-xs pointer-events-none">
        Rp
      </span>
      <input
        type="text"
        inputMode="numeric"
        required={required}
        disabled={disabled}
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        className={`w-full ${heightClass} pl-8 pr-3 bg-white border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 disabled:bg-slate-50`}
      />
    </div>
  );
}
