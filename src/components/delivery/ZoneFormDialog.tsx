import { useEffect, useId, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import { createDeliveryZone, updateDeliveryZone, type NewDeliveryZone } from "@/api/deliveryAdminApi";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { ToggleRow } from "@/components/ui/Toggle";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { DeliveryZone } from "@/types/delivery";
import { formatMoney } from "@/utils/money";

type Draft = {
  name: string;
  city: string;
  region: string;
  latitude: string;
  longitude: string;
  radiusKm: string;
  basePay: string;
  perKm: string;
  minPay: string;
  busyBonus: string;
  busyActive: boolean;
  extraShopPay: string;
  dayRunsEnabled: boolean;
  dayStartPay: string;
  dayPerOrder: string;
  dayMinPay: string;
  dayMinOrders: string;
  isDefault: boolean;
  isActive: boolean;
};

type FieldKey = keyof Omit<Draft, "busyActive" | "dayRunsEnabled" | "isDefault" | "isActive">;

const EMPTY: Draft = {
  name: "",
  city: "",
  region: "",
  latitude: "",
  longitude: "",
  radiusKm: "5",
  basePay: "",
  perKm: "",
  minPay: "",
  busyBonus: "0",
  busyActive: false,
  extraShopPay: "3.00",
  dayRunsEnabled: true,
  dayStartPay: "20.00",
  dayPerOrder: "5.00",
  dayMinPay: "70.00",
  dayMinOrders: "4",
  isDefault: false,
  isActive: true,
};

/** Maps the API's field names onto the form's, so a 422 lands beside the right input. */
const API_FIELDS: Record<string, FieldKey> = {
  name: "name",
  city: "city",
  region: "region",
  center_latitude: "latitude",
  center_longitude: "longitude",
  radius_km: "radiusKm",
  rider_base_pay: "basePay",
  rider_per_km: "perKm",
  rider_min_pay: "minPay",
  busy_bonus: "busyBonus",
  extra_shop_pay: "extraShopPay",
  day_start_pay: "dayStartPay",
  day_per_order: "dayPerOrder",
  day_min_pay: "dayMinPay",
  day_min_orders: "dayMinOrders",
};

function money(value: number) {
  return value.toFixed(2);
}

function fromZone(zone: DeliveryZone): Draft {
  return {
    name: zone.name,
    city: zone.city ?? "",
    region: zone.region ?? "",
    latitude: String(zone.centerLatitude),
    longitude: String(zone.centerLongitude),
    radiusKm: String(zone.radiusKm),
    basePay: money(zone.riderBasePay),
    perKm: money(zone.riderPerKm),
    minPay: money(zone.riderMinPay),
    busyBonus: money(zone.busyBonus),
    busyActive: zone.busyActive,
    extraShopPay: money(zone.extraShopPay),
    dayRunsEnabled: zone.dayRunsEnabled,
    dayStartPay: money(zone.dayStartPay),
    dayPerOrder: money(zone.dayPerOrder),
    dayMinPay: money(zone.dayMinPay),
    dayMinOrders: String(zone.dayMinOrders),
    isDefault: zone.isDefault,
    isActive: zone.isActive,
  };
}

/** The most orders the backend puts in one rider's day. */
const MOST_DAY_ORDERS = 14;

function isWholeBetween(value: string, least: number, most: number) {
  return /^\d+$/.test(value.trim()) && Number(value) >= least && Number(value) <= most;
}

const MONEY_PATTERN = /^\d{1,7}(\.\d{1,2})?$/;

function validate(draft: Draft): Partial<Record<FieldKey, string>> {
  const errors: Partial<Record<FieldKey, string>> = {};
  if (!draft.name.trim()) errors.name = "Give the zone a name riders and admins will recognise.";
  else if (draft.name.trim().length > 80) errors.name = "Keep the name to 80 characters.";
  if (!draft.city.trim()) errors.city = "Which city is this zone in?";

  const lat = Number(draft.latitude);
  if (draft.latitude.trim() === "" || !Number.isFinite(lat)) errors.latitude = "Enter the centre's latitude, e.g. 5.6037.";
  else if (lat < -90 || lat > 90) errors.latitude = "Latitude is between -90 and 90.";
  const lng = Number(draft.longitude);
  if (draft.longitude.trim() === "" || !Number.isFinite(lng)) errors.longitude = "Enter the centre's longitude, e.g. -0.1870.";
  else if (lng < -180 || lng > 180) errors.longitude = "Longitude is between -180 and 180.";

  const radius = Number(draft.radiusKm);
  if (!draft.radiusKm.trim() || !Number.isFinite(radius) || radius <= 0) errors.radiusKm = "Enter a radius above 0 km.";
  else if (radius > 200) errors.radiusKm = "200 km is the most a zone can cover.";
  else if (!/^\d+(\.\d{1,2})?$/.test(draft.radiusKm.trim())) errors.radiusKm = "Use at most two decimal places.";

  const moneyFields: Array<[FieldKey, string]> = [
    ["basePay", "base pay"],
    ["perKm", "pay per km"],
    ["minPay", "minimum pay"],
    ["busyBonus", "busy-time bonus"],
    ["extraShopPay", "pay for each extra store"],
    ["dayStartPay", "pay for starting"],
    ["dayPerOrder", "pay per order"],
    ["dayMinPay", "least a day pays"],
  ];
  for (const [key, label] of moneyFields) {
    const value = draft[key].trim();
    if (!value) errors[key] = `Enter the ${label} in cedis, e.g. 8.00.`;
    else if (!MONEY_PATTERN.test(value)) errors[key] = "Use cedis and pesewas, e.g. 12.50.";
  }
  if (draft.busyActive && !errors.busyBonus && Number(draft.busyBonus) <= 0) {
    errors.busyBonus = "Set a bonus above zero, or turn the busy-time bonus off.";
  }
  if (!isWholeBetween(draft.dayMinOrders, 1, MOST_DAY_ORDERS)) {
    errors.dayMinOrders = `Enter a whole number from 1 to ${MOST_DAY_ORDERS}.`;
  }
  return errors;
}

/** Same formula the backend uses: max(minimum, base + per km × km) + bonus when busy. */
export function riderPayFor(km: number, base: number, perKm: number, minimum: number, bonus: number, busy: boolean) {
  return Math.max(minimum, base + perKm * km) + (busy ? bonus : 0);
}

/** Same formula the backend uses for a rider's day: max(minimum, start + per km × km + per order × orders) + bonus when busy. */
function dayPayFor(draft: Draft, orders: number, km: number) {
  const distance = Math.round(Number(draft.perKm) * km * 100) / 100;
  const worked = Number(draft.dayStartPay) + distance + Number(draft.dayPerOrder) * orders;
  return {
    distance,
    topUp: Math.max(0, Number(draft.dayMinPay) - worked),
    total: Math.max(Number(draft.dayMinPay), worked) + (draft.busyActive ? Number(draft.busyBonus) : 0),
  };
}

function DayPayExample({ draft, ready }: { draft: Draft; ready: boolean }) {
  const ordersId = useId();
  const kmId = useId();
  const [orders, setOrders] = useState("8");
  const [km, setKm] = useState("30");
  const ordersOk = isWholeBetween(orders, 1, MOST_DAY_ORDERS);
  const kmOk = /^\d{1,3}(\.\d)?$/.test(km.trim());
  const pay = ready && ordersOk && kmOk ? dayPayFor(draft, Number(orders), Number(km)) : null;
  const row = "flex justify-between gap-3 px-3 py-1.5";
  return (
    <div className="rounded-card border border-line">
      <p className="border-b border-lineSoft px-3 py-2 text-[13px] font-medium text-ink">What a day would pay</p>
      <div className="grid grid-cols-2 gap-3 px-3 py-3">
        <FormField label="Orders" htmlFor={ordersId} error={ordersOk ? undefined : `From 1 to ${MOST_DAY_ORDERS}`}>
          <input id={ordersId} className="app-input" inputMode="numeric" value={orders} onChange={(event) => setOrders(event.target.value)} />
        </FormField>
        <FormField label="Distance in km" htmlFor={kmId} error={kmOk ? undefined : "For example 30"}>
          <input id={kmId} className="app-input" inputMode="decimal" value={km} onChange={(event) => setKm(event.target.value)} />
        </FormField>
      </div>
      <div aria-live="polite" className="border-t border-lineSoft pb-1.5 text-[13.5px]">
        {!pay ? (
          <p className="px-3 pb-1.5 pt-3 text-[13px] text-textMuted">Fill in the pay above to see an example.</p>
        ) : Number(orders) < Number(draft.dayMinOrders) ? (
          <p className="px-3 pb-1.5 pt-3 text-[13px] text-textMuted">
            Too few orders for a day here. They go out one by one, at the single trip pay above.
          </p>
        ) : (
          <dl className="pt-1.5">
            <div className={row}>
              <dt className="text-textMuted">Starting the day</dt>
              <dd className="tabular-nums text-ink">{formatMoney(Number(draft.dayStartPay))}</dd>
            </div>
            <div className={row}>
              <dt className="text-textMuted">{km.trim()} km at {formatMoney(Number(draft.perKm))}</dt>
              <dd className="tabular-nums text-ink">{formatMoney(pay.distance)}</dd>
            </div>
            <div className={row}>
              <dt className="text-textMuted">
                {orders.trim()} {Number(orders) === 1 ? "order" : "orders"} at {formatMoney(Number(draft.dayPerOrder))}
              </dt>
              <dd className="tabular-nums text-ink">{formatMoney(Number(draft.dayPerOrder) * Number(orders))}</dd>
            </div>
            {pay.topUp > 0 ? (
              <div className={row}>
                <dt className="text-textMuted">Topped up to the least a day pays</dt>
                <dd className="tabular-nums text-ink">{formatMoney(pay.topUp)}</dd>
              </div>
            ) : null}
            {draft.busyActive ? (
              <div className={row}>
                <dt className="text-textMuted">Busy-time bonus</dt>
                <dd className="tabular-nums text-ink">{formatMoney(Number(draft.busyBonus))}</dd>
              </div>
            ) : null}
            <div className={`${row} font-semibold`}>
              <dt className="text-ink">Rider gets</dt>
              <dd className="tabular-nums text-ink">{formatMoney(pay.total)}</dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
}

/** Splits "5.6037, -0.1870" (as copied from Google Maps) into its two numbers. */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

const DAY_PAY_FIELDS: FieldKey[] = ["perKm", "busyBonus", "dayStartPay", "dayPerOrder", "dayMinPay", "dayMinOrders"];

export function ZoneFormDialog({
  open,
  zone,
  currentDefault,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** Null to create a new zone. */
  zone: DeliveryZone | null;
  /** The zone that is the default now, if any, to say what turning default on replaces. */
  currentDefault: DeliveryZone | null;
  onClose: () => void;
  onSaved: (zone: DeliveryZone | null, created: boolean) => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const baseId = useId();
  const id = (key: string) => `${baseId}-${key}`;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [paste, setPaste] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(zone ? fromZone(zone) : EMPTY);
    setPaste("");
    setPasteError(null);
    setSubmitted(false);
    setServerErrors({});
    setFormError(null);
  }, [open, zone]);

  const errors = useMemo(() => validate(draft), [draft]);
  const shown = (key: FieldKey) => serverErrors[key] ?? (submitted ? errors[key] : undefined);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (key in serverErrors) setServerErrors((current) => ({ ...current, [key]: undefined }));
  };

  const preview = useMemo(() => {
    const base = Number(draft.basePay);
    const perKm = Number(draft.perKm);
    const minimum = Number(draft.minPay);
    const bonus = Number(draft.busyBonus) || 0;
    if (![base, perKm, minimum].every((value) => Number.isFinite(value)) || !draft.basePay || !draft.perKm || !draft.minPay) {
      return null;
    }
    return [2, 5, 10].map((km) => ({
      km,
      normal: riderPayFor(km, base, perKm, minimum, bonus, false),
      busy: bonus > 0 ? riderPayFor(km, base, perKm, minimum, bonus, true) : null,
    }));
  }, [draft.basePay, draft.busyBonus, draft.minPay, draft.perKm]);

  function applyPaste() {
    const parsed = parseCoordinates(paste);
    if (!parsed) {
      setPasteError("Paste two numbers separated by a comma, e.g. 5.6037, -0.1870.");
      return;
    }
    setPasteError(null);
    setDraft((current) => ({ ...current, latitude: String(parsed.latitude), longitude: String(parsed.longitude) }));
  }

  async function save() {
    setSubmitted(true);
    if (!token || Object.keys(errors).length > 0) return;
    const input: NewDeliveryZone = {
      name: draft.name,
      city: draft.city,
      region: draft.region,
      centerLatitude: Number(draft.latitude),
      centerLongitude: Number(draft.longitude),
      radiusKm: draft.radiusKm.trim(),
      riderBasePay: Number(draft.basePay).toFixed(2),
      riderPerKm: Number(draft.perKm).toFixed(2),
      riderMinPay: Number(draft.minPay).toFixed(2),
      busyBonus: Number(draft.busyBonus).toFixed(2),
      busyActive: draft.busyActive,
      extraShopPay: Number(draft.extraShopPay).toFixed(2),
      dayRunsEnabled: draft.dayRunsEnabled,
      dayStartPay: Number(draft.dayStartPay).toFixed(2),
      dayPerOrder: Number(draft.dayPerOrder).toFixed(2),
      dayMinPay: Number(draft.dayMinPay).toFixed(2),
      dayMinOrders: Number(draft.dayMinOrders),
      isDefault: draft.isDefault,
      isActive: draft.isActive,
    };
    setIsSaving(true);
    setFormError(null);
    setServerErrors({});
    try {
      const saved = zone ? await updateDeliveryZone(token, zone.id, input) : await createDeliveryZone(token, input);
      showToast({
        title: zone ? "Zone saved" : "Zone added",
        description: zone
          ? "New deliveries use the new pay. Deliveries already created keep what they were offered."
          : `${draft.name.trim()} is live for new deliveries.`,
        tone: "success",
      });
      onSaved(saved, !zone);
    } catch (failure) {
      if (failure instanceof ApiError && failure.fieldErrors?.length) {
        const mapped: Partial<Record<FieldKey, string>> = {};
        for (const entry of failure.fieldErrors) {
          const field = API_FIELDS[String(entry.loc[entry.loc.length - 1])];
          if (field) mapped[field] = entry.msg;
        }
        setServerErrors(mapped);
        if (Object.keys(mapped).length === 0) setFormError(failure.message);
      } else {
        setFormError(failure instanceof Error ? failure.message : "The zone wasn't saved. Try again.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  const otherDefault = currentDefault && currentDefault.id !== zone?.id ? currentDefault : null;
  const errorCount = submitted ? Object.keys(errors).length : 0;

  const textField = (key: FieldKey, label: string, props: { placeholder?: string; inputMode?: "decimal" | "numeric" | "text"; prefix?: string; helper?: string; optional?: boolean } = {}) => (
    <FormField label={label} htmlFor={id(key)} required={!props.optional} optional={props.optional} error={shown(key)} helper={props.helper}>
      <div className="relative">
        {props.prefix ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-textMuted" aria-hidden>
            {props.prefix}
          </span>
        ) : null}
        <input
          id={id(key)}
          className={`app-input ${props.prefix ? "pl-11" : ""}`}
          inputMode={props.inputMode ?? "text"}
          value={draft[key]}
          placeholder={props.placeholder}
          aria-invalid={shown(key) ? true : undefined}
          onChange={(event) => set(key, event.target.value)}
        />
      </div>
    </FormField>
  );

  return (
    <Modal
      open={open}
      size="lg"
      title={zone ? `Edit ${zone.name}` : "Add a pay zone"}
      description="A zone is a circle around a centre point. A delivery's pay comes from the zone its pickup falls in."
      onClose={isSaving ? () => undefined : onClose}
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-textMuted" aria-live="polite">
            {errorCount ? `${errorCount} field${errorCount === 1 ? "" : "s"} to fix` : "Changes apply to new deliveries only."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} isLoading={isSaving}>
              {zone ? "Save zone" : "Add zone"}
            </Button>
          </div>
        </div>
      }
    >
      <form
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <section className="space-y-4">
          <h3 className="text-[13.5px] font-medium text-ink">Where</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {textField("name", "Zone name", { placeholder: "e.g. Osu and Labone" })}
            {textField("city", "City", { placeholder: "e.g. Accra" })}
            {textField("region", "Region", { placeholder: "e.g. Greater Accra", optional: true })}
            {textField("radiusKm", "Radius in km", {
              inputMode: "decimal",
              placeholder: "5",
              helper: "Pickups within this distance of the centre use this zone.",
            })}
          </div>
          <div className="rounded-card border border-line bg-surfaceMuted p-3">
            <FormField
              label="Paste the centre from Google Maps"
              htmlFor={id("paste")}
              optional
              error={pasteError ?? undefined}
              helper="Right-click a spot in Google Maps, copy the numbers, paste them here."
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={id("paste")}
                  className="app-input"
                  value={paste}
                  placeholder="5.6037, -0.1870"
                  onChange={(event) => setPaste(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyPaste();
                    }
                  }}
                />
                <Button variant="secondary" onClick={applyPaste} disabled={!paste.trim()}>
                  Use these
                </Button>
              </div>
            </FormField>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {textField("latitude", "Centre latitude", { inputMode: "decimal", placeholder: "5.6037" })}
            {textField("longitude", "Centre longitude", { inputMode: "decimal", placeholder: "-0.1870" })}
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="text-[13.5px] font-medium text-ink">What a single trip pays</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {textField("basePay", "Base pay", { inputMode: "decimal", prefix: "GH₵", placeholder: "8.00" })}
            {textField("perKm", "Per km", { inputMode: "decimal", prefix: "GH₵", placeholder: "2.00" })}
            {textField("minPay", "Minimum", {
              inputMode: "decimal",
              prefix: "GH₵",
              placeholder: "10.00",
              helper: "A short trip never pays less than this.",
            })}
          </div>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            {textField("busyBonus", "Busy-time bonus", {
              inputMode: "decimal",
              prefix: "GH₵",
              placeholder: "3.00",
              helper: "Added on top while the bonus is switched on.",
            })}
            <div className="divide-y divide-lineSoft sm:pt-5">
              <ToggleRow
                label="Busy-time bonus on"
                description="Turn on at peak times or in bad weather to get orders claimed faster."
                checked={draft.busyActive}
                onChange={(value) => set("busyActive", value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {textField("extraShopPay", "Each extra store", {
              inputMode: "decimal",
              prefix: "GH₵",
              placeholder: "3.00",
              helper: "Added for every store after the first, when one trip collects from several.",
            })}
          </div>

          <div className="rounded-card border border-line">
            <p className="border-b border-lineSoft px-3 py-2 text-[13px] font-medium text-ink">What a rider would earn</p>
            {preview ? (
              <table className="w-full text-[13.5px]">
                <caption className="sr-only">Rider pay for sample distances</caption>
                <thead>
                  <tr className="text-left text-[12.5px] text-textMuted">
                    <th scope="col" className="px-3 py-1.5 font-medium">Trip</th>
                    <th scope="col" className="px-3 py-1.5 text-right font-medium">Normal</th>
                    {preview[0].busy !== null ? (
                      <th scope="col" className="px-3 py-1.5 text-right font-medium">With bonus</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-lineSoft">
                  {preview.map((row) => (
                    <tr key={row.km}>
                      <th scope="row" className="px-3 py-1.5 text-left font-normal text-textMuted">{row.km} km</th>
                      <td className="px-3 py-1.5 text-right tabular-nums text-ink">{formatMoney(row.normal)}</td>
                      {row.busy !== null ? (
                        <td className="px-3 py-1.5 text-right tabular-nums text-ink">{formatMoney(row.busy)}</td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-3 py-3 text-[13px] text-textMuted">Fill in base, per km and minimum to see examples.</p>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <h3 className="text-[13.5px] font-medium text-ink">What a rider&apos;s day pays</h3>
            <p className="mt-0.5 text-[13px] text-textMuted">
              A rider books this area for a day, collects every day order, then delivers them one after another. The
              distance is paid at the same rate per km as a single trip.
            </p>
          </div>
          <ToggleRow
            label="Riders can book days here"
            description="When off, day orders go out one by one instead."
            checked={draft.dayRunsEnabled}
            onChange={(value) => set("dayRunsEnabled", value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {textField("dayStartPay", "Starting the day", { inputMode: "decimal", prefix: "GH₵", placeholder: "20.00" })}
            {textField("dayPerOrder", "Per order", { inputMode: "decimal", prefix: "GH₵", placeholder: "5.00" })}
            {textField("dayMinPay", "Least a day pays", {
              inputMode: "decimal",
              prefix: "GH₵",
              placeholder: "70.00",
              helper: "Riders see this before they book.",
            })}
            {textField("dayMinOrders", "Fewest orders", {
              inputMode: "numeric",
              placeholder: "4",
              helper: "With fewer, no day opens and the orders go out one by one.",
            })}
          </div>
          <DayPayExample draft={draft} ready={DAY_PAY_FIELDS.every((key) => !errors[key])} />
        </section>

        <section className="divide-y divide-lineSoft">
          <ToggleRow
            label="Default zone"
            description={
              otherDefault
                ? `Used when a pickup is outside every zone. Only one zone can be the default; now it's ${otherDefault.name}.`
                : "Used when a pickup is outside every zone. Without a default, those deliveries get no rider pay."
            }
            checked={draft.isDefault}
            onChange={(value) => set("isDefault", value)}
          />
          {zone ? (
            <ToggleRow
              label="Active"
              description="An inactive zone isn't used for new deliveries. Past deliveries keep their pay."
              checked={draft.isActive}
              onChange={(value) => set("isActive", value)}
            />
          ) : null}
        </section>

        {formError ? <InlineAlert tone="danger">{formError}</InlineAlert> : null}
      </form>
    </Modal>
  );
}
