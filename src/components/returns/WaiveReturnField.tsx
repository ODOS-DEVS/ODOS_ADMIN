/** The tick the server needs before settling a return whose item isn't back yet. */
export function WaiveReturnField({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-control border border-line p-3">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-accent"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block text-[13.5px] font-medium text-ink">Shop doesn&apos;t want it back</span>
        <span className="block text-[12.5px] text-textMuted">
          The item isn&apos;t marked as received yet. Tick this to finish without it, or choose &ldquo;Item
          received&rdquo; once the shop has it.
        </span>
      </span>
    </label>
  );
}
