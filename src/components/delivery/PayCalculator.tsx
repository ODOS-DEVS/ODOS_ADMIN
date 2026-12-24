import { useId, useState } from "react";

import { quoteDeliveryPay } from "@/api/deliveryAdminApi";
import { MoneyValue, minimumTopUp } from "@/components/delivery/DeliveryUi";
import { parseCoordinates } from "@/components/delivery/ZoneFormDialog";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { DeliveryQuote } from "@/types/delivery";
import { formatKm } from "@/utils/deliveryLabels";

/**
 * "What would a rider get for this trip?" — asks the API, so the answer uses
 * the live zones and exactly the backend's maths (road factor included), not
 * a copy of it.
 */
export function PayCalculator() {
  const { token } = useAdminAuth();
  const pickupId = useId();
  const dropoffId = useId();
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [errors, setErrors] = useState<{ pickup?: string; dropoff?: string }>({});
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  async function calculate() {
    const from = parseCoordinates(pickup);
    const to = parseCoordinates(dropoff);
    const nextErrors = {
      pickup: from ? undefined : "Paste the pickup as latitude, longitude, e.g. 5.6037, -0.1870.",
      dropoff: to ? undefined : "Paste the drop-off as latitude, longitude, e.g. 5.5600, -0.2050.",
    };
    setErrors(nextErrors);
    if (!from || !to || !token) return;
    setIsLoading(true);
    setRequestError(null);
    try {
      setQuote(
        await quoteDeliveryPay(token, {
          pickupLatitude: from.latitude,
          pickupLongitude: from.longitude,
          dropoffLatitude: to.latitude,
          dropoffLongitude: to.longitude,
        }),
      );
    } catch (failure) {
      setQuote(null);
      setRequestError(failure instanceof Error ? failure.message : "Couldn't work out the pay. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  const breakdown = quote?.riderPayBreakdown;

  return (
    <SectionCard
      title="Pay calculator"
      description="Check what a rider would earn for a trip, using the zones as they are now."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void calculate();
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <FormField label="Pickup point" htmlFor={pickupId} error={errors.pickup} helper="Latitude, longitude from Google Maps.">
            <input
              id={pickupId}
              className="app-input"
              value={pickup}
              placeholder="5.6037, -0.1870"
              onChange={(event) => setPickup(event.target.value)}
            />
          </FormField>
          <FormField label="Drop-off point" htmlFor={dropoffId} error={errors.dropoff}>
            <input
              id={dropoffId}
              className="app-input"
              value={dropoff}
              placeholder="5.5600, -0.2050"
              onChange={(event) => setDropoff(event.target.value)}
            />
          </FormField>
        </div>
        <Button type="submit" variant="secondary" isLoading={isLoading} className="w-full sm:w-auto">
          Work out rider pay
        </Button>
      </form>

      {requestError ? <InlineAlert tone="danger" className="mt-4">{requestError}</InlineAlert> : null}

      {quote ? (
        <div className="mt-4 rounded-card border border-line" aria-live="polite">
          {quote.riderPayAmount === null ? (
            <p className="px-3 py-3 text-[13.5px] text-ink">
              No active zone covers that pickup and there is no default zone, so this trip would get no rider pay. Add a
              zone that covers it, or set a default.
            </p>
          ) : (
            <dl className="divide-y divide-lineSoft text-[13.5px]">
              <div className="flex justify-between gap-3 px-3 py-2">
                <dt className="text-textMuted">Zone</dt>
                <dd className="text-right text-ink">{quote.zone?.name ?? breakdown?.zone ?? "Default zone"}</dd>
              </div>
              <div className="flex justify-between gap-3 px-3 py-2">
                <dt className="text-textMuted">Distance by road</dt>
                <dd className="tabular-nums text-ink">{formatKm(quote.distanceKm ?? breakdown?.distanceKm)}</dd>
              </div>
              {breakdown ? (
                <>
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-textMuted">Base pay</dt>
                    <dd className="text-ink"><MoneyValue value={breakdown.base} /></dd>
                  </div>
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-textMuted">Distance pay</dt>
                    <dd className="text-ink"><MoneyValue value={breakdown.distance} /></dd>
                  </div>
                  {minimumTopUp(breakdown, quote.riderPayAmount) ? (
                    <div className="flex justify-between gap-3 px-3 py-2">
                      <dt className="text-textMuted">Topped up to the zone minimum</dt>
                      <dd className="text-ink"><MoneyValue value={minimumTopUp(breakdown, quote.riderPayAmount)} /></dd>
                    </div>
                  ) : null}
                  {breakdown.bonus ? (
                    <div className="flex justify-between gap-3 px-3 py-2">
                      <dt className="text-textMuted">Busy-time bonus</dt>
                      <dd className="text-ink"><MoneyValue value={breakdown.bonus} /></dd>
                    </div>
                  ) : null}
                </>
              ) : null}
              <div className="flex justify-between gap-3 px-3 py-2.5 font-semibold">
                <dt className="text-ink">Rider gets</dt>
                <dd className="text-ink"><MoneyValue value={quote.riderPayAmount} /></dd>
              </div>
            </dl>
          )}
        </div>
      ) : null}
    </SectionCard>
  );
}
