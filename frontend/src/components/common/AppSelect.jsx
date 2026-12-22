import Select from "react-select";

const customStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: "40px",
    borderRadius: "0.625rem",
    borderColor: state.isFocused ? "#059669" : "#e2e8f0",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(5, 150, 105, 0.15)" : "none",
    "&:hover": {
      borderColor: state.isFocused ? "#059669" : "#cbd5e1",
    },
    backgroundColor: state.isDisabled ? "#f8fafc" : "#ffffff",
    fontSize: "0.875rem",
  }),
  menu: (base) => ({
    ...base,
    borderRadius: "0.75rem",
    overflow: "hidden",
    boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.12)",
    zIndex: 60,
  }),
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999,
  }),
  option: (base, state) => ({
    ...base,
    fontSize: "0.875rem",
    backgroundColor: state.isSelected
      ? "#059669"
      : state.isFocused
      ? "#ecfdf5"
      : "#ffffff",
    color: state.isSelected ? "#ffffff" : "#0f172a",
    cursor: "pointer",
  }),
  placeholder: (base) => ({
    ...base,
    color: "#94a3b8",
  }),
};

export default function AppSelect({
  options = [],
  value,
  onChange,
  placeholder = "Pilih...",
  isClearable = false,
  isSearchable = true,
  isDisabled = false,
  formatOptionLabel = undefined,
  className = "",
}) {
  const selectedOption =
    options.find((opt) => String(opt.value) === String(value)) || null;

  return (
    <Select
      className={className}
      options={options}
      value={selectedOption}
      onChange={(opt) => onChange(opt ? opt.value : "")}
      placeholder={placeholder}
      isClearable={isClearable}
      isSearchable={isSearchable}
      isDisabled={isDisabled}
      formatOptionLabel={formatOptionLabel}
      styles={customStyles}
      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
      noOptionsMessage={() => "Tidak ada pilihan"}
    />
  );
}
