import { Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  buildDeliverySettingsDraft,
  getDeliverySettings,
  updateDeliverySettings,
  type DeliverySettings,
  type DeliverySettingsDraft,
} from "@/api/deliverySettingsApi";
import { AdminPageSkeleton } from "@/components/admin/AdminShell";
import { DistanceBandsEditor, checkBands, parseAmount } from "@/components/delivery/DistanceBandsEditor";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { Toggle, ToggleRow } from "@/components/ui/Toggle";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useToast } from "@/hooks/useToast";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { formatMoney } from "@/utils/money";

const MOST_EXTRA_FEE = 100;
/** The hours the API accepts for closing day orders. */
const CUTOFF_HOURS = Array.from({ length: 11 }, (_, index) => index + 6);
const EXAMPLE_KM = 5;

function hourLabel(hour: number) {
  if (hour === 12) return "12 noon";
  return hour < 12 ? `${hour} am` : `${hour - 12} pm`;
}

function MethodFields({
  title,
  titleValue,
  etaValue,
  feeValue,
  feeLabel,
  enabled,
  onTitleChange,
  onEtaChange,
  onFeeChange,
  onEnabledChange,
}: {
  title: string;
  titleValue: string;
  etaValue: string;
  feeValue: number;
  feeLabel: string;
  enabled: boolean;
  onTitleChange: (value: string) => void;
  onEtaChange: (value: string) => void;
  onFeeChange: (value: number) => void;
  onEnabledChange: (value: boolean) => void;
}) {
  return (
    <div className="rounded-card border border-line bg-surfaceMuted p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-textStrong">{title}</p>
          <p className="mt-1 text-sm text-textMuted">Shown to shoppers at checkout and on order tracking.</p>
        </div>
        <Toggle checked={enabled} onChange={onEnabledChange} label={`${title} enabled`} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-medium text-textStrong">Display title</label>
          <input
            className="app-input"
            value={titleValue}
            onChange={(event) => onTitleChange(event.target.value)}
            disabled={!enabled}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-textStrong">ETA label</label>
          <input
            className="app-input"
            value={etaValue}
            onChange={(event) => onEtaChange(event.target.value)}
            disabled={!enabled}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-textStrong">{feeLabel}</label>
          <input
            className="app-input"
            type="number"
            min="0"
            step="0.01"
            value={feeValue}
            onChange={(event) => onFeeChange(Number(event.target.value))}
            disabled={!enabled}
          />
        </div>
      </div>
    </div>
  );
}

export function DeliverySettingsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { allows, deniedReason } = useAdminPermissions();
  const canEdit = allows("deliveryManageSettings");
  const [settings, setSettings] = useState<DeliverySettings | null>(null);
  const [draft, setDraft] = useState<DeliverySettingsDraft | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    void getDeliverySettings(token)
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        setSettings(loaded);
        setDraft(buildDeliverySettingsDraft(loaded));
      })
      .catch((loadError) => {
        if (cancelled) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Unable to load delivery settings.");
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const hasChanges = useMemo(() => {
    if (!settings || !draft) {
      return false;
    }
    return JSON.stringify(buildDeliverySettingsDraft(settings)) !== JSON.stringify(draft);
  }, [draft, settings]);

  function updateDraft<K extends keyof DeliverySettingsDraft>(key: K, value: DeliverySettingsDraft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  const bandErrors = useMemo(() => checkBands(draft?.distanceBands ?? []), [draft?.distanceBands]);
  const extraFee = parseAmount(draft?.extraShopFee ?? "");
  const extraFeeOk = extraFee !== null && extraFee <= MOST_EXTRA_FEE;
  const hasErrors = bandErrors.some(Boolean) || !extraFeeOk;

  async function handleSave() {
    if (!token || !draft) {
      return;
    }
    if (hasErrors) {
      showToast({
        title: "Some prices need fixing first",
        description: "Look for the notes in red under Prices by distance.",
        tone: "error",
      });
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateDeliverySettings(token, draft);
      setSettings(updated);
      setDraft(buildDeliverySettingsDraft(updated));
      showToast({
        title: "Delivery settings saved",
        description: "New orders use these prices from now on.",
        tone: "success",
      });
    } catch (saveError) {
      showToast({
        title: "Unable to save delivery settings",
        description: saveError instanceof Error ? saveError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <AdminPageSkeleton blocks={2} />;
  }

  if (error || !draft || !settings) {
    return <ErrorState description={error ?? "Delivery settings could not be loaded."} />;
  }

  const exampleBand = hasErrors ? null : draft.distanceBands.find((band) => Number(band.upToKm) >= EXAMPLE_KM);
  const lastBand = draft.distanceBands[draft.distanceBands.length - 1];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Shopper delivery fees"
        description="What shoppers pay for delivery, who gets it free, and what the choices at checkout are called."
        actions={
          <Button
            onClick={() => void handleSave()}
            isLoading={isSaving}
            disabled={!hasChanges || !canEdit}
            leftIcon={<Save className="size-4" />}
          >
            Save changes
          </Button>
        }
      />

      {canEdit ? null : <InlineAlert>{deniedReason("deliveryManageSettings")} You can still look.</InlineAlert>}

      <fieldset disabled={!canEdit} className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="min-w-0 space-y-6">
          <SectionCard
            title="Prices by distance"
            description="How far the store is from the shopper sets the price. The farthest store counts when one rider collects from several."
          >
            <div className="space-y-5">
              <ToggleRow
                label="Use prices by distance"
                description={
                  draft.distancePricing
                    ? "The shopping app charges the prices below."
                    : "Switched off. Every order uses the older flat fees further down."
                }
                checked={draft.distancePricing}
                onChange={(value) => updateDraft("distancePricing", value)}
              />
              <DistanceBandsEditor
                bands={draft.distanceBands}
                errors={bandErrors}
                onChange={(value) => updateDraft("distanceBands", value)}
              />
              <p className="text-[13px] text-textMuted">
                Past {lastBand.upToKm || "the last"} km, the store sends the order by rider, bus or parcel at the older
                standard fee.
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  label="Each extra store (GH₵)"
                  htmlFor="extra-shop-fee"
                  helper="Added for every store after the first on the same trip."
                  error={extraFeeOk ? undefined : `Enter an amount from 0 to ${MOST_EXTRA_FEE}, like 6 or 6.50.`}
                >
                  <input
                    id="extra-shop-fee"
                    className="app-input"
                    inputMode="decimal"
                    value={draft.extraShopFee}
                    aria-invalid={extraFeeOk ? undefined : true}
                    onChange={(event) => updateDraft("extraShopFee", event.target.value)}
                  />
                </FormField>
                <FormField
                  label="Day orders close at"
                  htmlFor="day-cutoff"
                  helper={`Ordered before ${hourLabel(draft.dayCutoffHour)}, it can go out the same day. Later orders go the next riding day.`}
                >
                  <select
                    id="day-cutoff"
                    className="app-select"
                    value={draft.dayCutoffHour}
                    onChange={(event) => updateDraft("dayCutoffHour", Number(event.target.value))}
                  >
                    {CUTOFF_HOURS.map((hour) => (
                      <option key={hour} value={hour}>
                        {hourLabel(hour)}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Older flat fees"
            description="Used by the older shopping app, and for orders too far away for the distances above."
          >
            <div className="space-y-4">
              <p className="text-[13.5px] text-textMuted">
                Far-away orders use only the standard fee and its name. Switching same-day off also takes Fast delivery
                away from the newer app.
              </p>
              <MethodFields
                title="Standard delivery"
                titleValue={draft.economyTitle}
                etaValue={draft.economyEta}
                feeValue={draft.economyFee}
                feeLabel="Standard fee (GH₵)"
                enabled={draft.economyEnabled}
                onTitleChange={(value) => updateDraft("economyTitle", value)}
                onEtaChange={(value) => updateDraft("economyEta", value)}
                onFeeChange={(value) => updateDraft("economyFee", value)}
                onEnabledChange={(value) => updateDraft("economyEnabled", value)}
              />
              <MethodFields
                title="Express delivery"
                titleValue={draft.expressTitle}
                etaValue={draft.expressEta}
                feeValue={draft.expressFee}
                feeLabel="Express fee (GH₵)"
                enabled={draft.expressEnabled}
                onTitleChange={(value) => updateDraft("expressTitle", value)}
                onEtaChange={(value) => updateDraft("expressEta", value)}
                onFeeChange={(value) => updateDraft("expressFee", value)}
                onEnabledChange={(value) => updateDraft("expressEnabled", value)}
              />
              <MethodFields
                title="Same-day delivery"
                titleValue={draft.sameDayTitle}
                etaValue={draft.sameDayEta}
                feeValue={draft.sameDayFee}
                feeLabel="Same-day fee (GH₵)"
                enabled={draft.sameDayEnabled}
                onTitleChange={(value) => updateDraft("sameDayTitle", value)}
                onEtaChange={(value) => updateDraft("sameDayEta", value)}
                onFeeChange={(value) => updateDraft("sameDayFee", value)}
                onEnabledChange={(value) => updateDraft("sameDayEnabled", value)}
              />
            </div>
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-6">
          <SectionCard title="Free delivery" description="Stores can also give free delivery themselves, and then pay for it.">
            <div className="space-y-4">
              <ToggleRow
                label="ODOS gives free delivery"
                description={
                  draft.odosFreeDelivery
                    ? `ODOS pays for delivery on orders of ${formatCurrency(draft.freeShippingThreshold)} or more. Nothing is taken from the stores.`
                    : "Switched off. Shoppers pay for delivery unless a store gives it free, and that store pays for it out of its payout."
                }
                checked={draft.odosFreeDelivery}
                onChange={(value) => updateDraft("odosFreeDelivery", value)}
              />
              <FormField
                label="Free from (GH₵)"
                htmlFor="free-from"
                helper="The older shopping app always gives free standard delivery from this amount, even with the switch off."
              >
                <input
                  id="free-from"
                  className="app-input"
                  type="number"
                  min="0"
                  step="1"
                  value={draft.freeShippingThreshold}
                  onChange={(event) => updateDraft("freeShippingThreshold", Number(event.target.value))}
                />
              </FormField>
            </div>
          </SectionCard>

          <SectionCard title="Collecting">
            <ToggleRow
              label="Shoppers can collect it themselves"
              description="Free. Offered when everything comes from one store that has an address."
              checked={draft.collectEnabled}
              onChange={(value) => updateDraft("collectEnabled", value)}
            />
          </SectionCard>

          <SectionCard title="Same-day rules in the older app" description="The older shopping app offers same-day only when the address and order time qualify.">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-textStrong">Order cutoff hour (24h, Accra time)</label>
                <input
                  className="app-input"
                  type="number"
                  min="0"
                  max="23"
                  value={draft.sameDayCutoffHour}
                  onChange={(event) => updateDraft("sameDayCutoffHour", Number(event.target.value))}
                />
                <p className="mt-2 text-sm text-textMuted">
                  Shoppers can order same-day before {draft.sameDayCutoffHour}:00, Monday through Saturday.
                </p>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-textStrong">Eligible regions</label>
                <textarea
                  className="app-input min-h-[220px] resize-y"
                  value={draft.sameDayRegionsText}
                  onChange={(event) => updateDraft("sameDayRegionsText", event.target.value)}
                  placeholder={"greater accra\naccra\ntema"}
                />
                <p className="mt-2 text-sm text-textMuted">
                  One region per line or comma-separated. Matching is case-insensitive and checks if the shopper&apos;s region contains these values.
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard compact title="Live preview">
            <div className="space-y-3 text-sm">
              <p className="text-textMuted">
                Last updated {formatDateTime(settings.updatedAt)}
              </p>
              {draft.distancePricing ? (
                <div className="rounded-card border border-line px-4 py-3">
                  <p className="font-medium text-textStrong">A store {EXAMPLE_KM} km away</p>
                  <p className="mt-1 text-textMuted">
                    {exampleBand
                      ? `Day delivery ${formatMoney(Number(exampleBand.day))}, fast ${formatMoney(Number(exampleBand.fast))}. With a second store on the trip, ${formatMoney(Number(draft.extraShopFee))} more.`
                      : hasErrors
                        ? "Fix the prices to see an example."
                        : `Too far for these distances: ${formatMoney(draft.economyFee)}, sent by the store.`}
                  </p>
                </div>
              ) : null}
              <p className="text-textMuted">In the older app</p>
              <div className="rounded-card border border-line px-4 py-3">
                <p className="font-medium text-textStrong">Standard</p>
                <p className="mt-1 text-textMuted">
                  {draft.economyTitle}, {formatCurrency(draft.economyFee)}, free over {formatCurrency(draft.freeShippingThreshold)}
                </p>
              </div>
              <div className="rounded-card border border-line px-4 py-3">
                <p className="font-medium text-textStrong">Express</p>
                <p className="mt-1 text-textMuted">
                  {draft.expressTitle}, {formatCurrency(draft.expressFee)}, {draft.expressEta}
                </p>
              </div>
              <div className="rounded-card border border-line px-4 py-3">
                <p className="font-medium text-textStrong">Same-day</p>
                <p className="mt-1 text-textMuted">
                  {draft.sameDayTitle}, {formatCurrency(draft.sameDayFee)}, before {draft.sameDayCutoffHour}:00 in eligible regions
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </fieldset>
    </div>
  );
}
