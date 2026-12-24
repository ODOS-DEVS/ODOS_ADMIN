type ToggleProps = {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  label?: string;
};

/** Standalone switch control. Use ToggleRow when it needs a label + description block. */
export function Toggle({ checked, onChange, disabled = false, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[18px] w-8 shrink-0 rounded-full transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-3 after:content-[''] disabled:cursor-not-allowed disabled:opacity-50 max-sm:my-[13px] ${
        checked ? "bg-ink" : "bg-lineStrong"
      }`}
    >
      <span
        className={`absolute top-0.5 size-3.5 rounded-full bg-white transition-[left] duration-150 ${
          checked ? "left-4" : "left-0.5"
        }`}
      />
    </button>
  );
}

type ToggleRowProps = {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
};

export function ToggleRow({ label, description, checked, onChange, disabled = false }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-[13px] text-textMuted">{description}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} label={label} />
    </div>
  );
}
