import DatePicker, { registerLocale } from "react-datepicker";
import { id as idLocale } from "date-fns/locale";
import { Calendar } from "lucide-react";
import "react-datepicker/dist/react-datepicker.css";

registerLocale("id", idLocale);

export default function AppDatePicker({
  selected,
  onChange,
  minDate = null,
  maxDate = null,
  placeholderText = "Pilih tanggal",
  isClearable = false,
  disabled = false,
  className = "",
}) {
  return (
    <div className={`relative ${className}`}>
      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
      <DatePicker
        locale="id"
        selected={selected}
        onChange={onChange}
        minDate={minDate}
        maxDate={maxDate}
        dateFormat="dd MMM yyyy"
        placeholderText={placeholderText}
        isClearable={isClearable}
        disabled={disabled}
        portalId="root-datepicker-portal"
        className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-[0.625rem] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 disabled:bg-slate-50"
      />
    </div>
  );
}
