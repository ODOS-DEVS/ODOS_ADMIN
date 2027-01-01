import React, { useState } from 'react';
import {
  EligibilityRules,
  ELIGIBILITY_PRESETS,
  EMPTY_ELIGIBILITY_RULES,
} from '../../types/eligibility';

interface EligibilityRulesEditorProps {
  value: EligibilityRules | null | undefined;
  onChange: (rules: EligibilityRules | null) => void;
}

/**
 * Component for editing who should see a promotion.
 *
 * You can either:
 * 1. Click quick presets (e.g., "First-time buyers")
 * 2. Manually enter specific numbers
 *
 * Leave fields blank to ignore them.
 */
export const EligibilityRulesEditor: React.FC<EligibilityRulesEditorProps> = ({
  value,
  onChange,
}) => {
  const [rules, setRules] = useState<EligibilityRules>(value || {});
  const hasAnyRules = Object.values(rules).some((v) => v !== undefined && v !== null);

  const updateRules = (newRules: EligibilityRules) => {
    setRules(newRules);
    const hasRules = Object.values(newRules).some((v) => v !== undefined && v !== null);
    onChange(hasRules ? newRules : null);
  };

  const applyPreset = (preset: Partial<EligibilityRules>) => {
    const newRules = { ...preset } as EligibilityRules;
    updateRules(newRules);
  };

  const clearRules = () => {
    updateRules({});
  };

  const updateField = (
    field: keyof EligibilityRules,
    value: string
  ) => {
    const numValue = value === '' ? undefined : parseInt(value, 10);
    updateRules({
      ...rules,
      [field]: numValue,
    });
  };

  return (
    <fieldset className="mb-4 rounded-card border border-line p-4">
      <legend className="mb-3 px-1 font-display text-[15px] font-semibold text-ink">
        Who should see this promotion? (Optional)
      </legend>

      {/* Quick Presets */}
      <div className="mb-4">
        <p className="mb-2 text-[12.5px] font-medium text-textMuted">Quick presets:</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {Object.entries(ELIGIBILITY_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(preset)}
              className="max-sm:min-h-10 h-8 rounded-control border border-lineStrong bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              title={preset.description}
            >
              {preset.label}
            </button>
          ))}
          {hasAnyRules && (
            <button
              type="button"
              onClick={clearRules}
              className="max-sm:min-h-10 h-8 rounded-control border border-dangerLine bg-surface px-3 text-[13px] font-medium text-danger-text transition-colors hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-danger/25"
            >
              Clear rules
            </button>
          )}
        </div>
      </div>

      {/* Manual Entry */}
      <div className="space-y-3 text-sm">
        <div>
          <label className="mb-1 block text-[13px] font-medium text-ink2">
            Minimum lifetime orders (customers must have at least this many orders)
          </label>
          <input
            type="number"
            min="0"
            value={rules.minLifetimeOrderCount ?? ''}
            onChange={(e) => updateField('minLifetimeOrderCount', e.target.value)}
            placeholder="Leave blank to ignore"
            className="app-input w-full"
          />
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-medium text-ink2">
            Maximum lifetime orders (customers must have at most this many orders)
          </label>
          <input
            type="number"
            min="0"
            value={rules.maxLifetimeOrderCount ?? ''}
            onChange={(e) => updateField('maxLifetimeOrderCount', e.target.value)}
            placeholder="Leave blank to ignore"
            className="app-input w-full"
          />
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-medium text-ink2">
            Minimum lifetime spend in GH₵ (customers must have spent at least this much)
          </label>
          <input
            type="number"
            min="0"
            value={rules.minLifetimeSpend ?? ''}
            onChange={(e) => updateField('minLifetimeSpend', e.target.value)}
            placeholder="Leave blank to ignore"
            className="app-input w-full"
          />
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-medium text-ink2">
            Dormant days since last order (customers inactive for at least this many days)
          </label>
          <input
            type="number"
            min="0"
            value={rules.dormantDaysSinceLastOrder ?? ''}
            onChange={(e) => updateField('dormantDaysSinceLastOrder', e.target.value)}
            placeholder="Leave blank to ignore"
            className="app-input w-full"
          />
        </div>
      </div>

      <p className="mt-3 text-[12.5px] text-textMuted">
        If you don't set any rules, everyone will see this promotion.
      </p>
    </fieldset>
  );
};

export default EligibilityRulesEditor;
