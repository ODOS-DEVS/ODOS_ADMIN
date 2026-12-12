# Data the redesign needs and the API doesn't have

Checked against `app/routes/admin.py` (113 routes) on 12 Dec 2026. Each entry
says what the frames show, what exists today, and what the screen does in the
meantime — no screen invents a number to fill one of these.

The designers flagged some of this themselves in `00 · Read me first` under
"What's real and what's illustrative". Those are marked **(designer-flagged)**.

---

## 1. Vendor balances table — screen 07 Payouts

**Frame shows** a table of every vendor: Available · On hold · Last payout ·
Payout account, with the footnote "Avantex can't withdraw until they add a
payout account."

**Exists** `/admin/payouts/withdrawals` — the *requests* only.

**Missing** a per-vendor balance list. The data is in `app/models/wallet.py`
(`VendorWallet.available_balance`, `payout_account_name`, `payout_account_number`)
but no admin endpoint exposes it.

**Suggested** `GET /admin/payouts/vendor-balances` returning vendor id, store
name, available, on-hold, last payout date, and whether a payout account is set.

**Meanwhile** the panel shows an empty state naming this gap.

---

## 2. "Request changes" on a product — screen 03 Review queue

**Frame shows** three decisions: Reject · Request changes · Approve, with the
hint "Request changes is suggested because of the phone number."

**Exists** `PATCH /admin/products/{id}/status` with
`ProductStatus = pending | active | hidden | suspended`.

**Missing** a changes-requested state, and a reason field to carry the
instruction back to the vendor. Mapping it onto `hidden` would silently drop
the reason, which is the only part the vendor needs.

**Meanwhile** the button renders disabled with a title explaining why. Reject
and Approve work.

---

## 3. On-hold balances and commission — screens 07, 19

**Frame assumes** 10% commission and a 3-day hold after delivery before a
vendor can withdraw. This is open **stakeholder decision #2** in the
designer's own list, not just a missing endpoint.

**Exists** `VendorWallet.total_commission` and the platform ledger's
`commission_balance`, so commission is modelled. A *hold period* is not.

**Meanwhile** "On hold" is omitted rather than shown as zero, because zero
would read as "nothing is held" instead of "holds don't exist yet".

---

## 4. Two-person rule — screen 12 Settings

**Frame assumes** maintenance mode and sending a payout need a second admin
or a two-step confirmation. Open **stakeholder decision #3**.

**Exists** nothing. No approval-chain model.

---

## 5. Server-side admin preferences — screen 12 Settings

**Frame shows** general settings as console configuration.

**Exists** `getStoredAdminPreferences()` in `localStorage` only. Settings do
not follow an admin to another browser, and nothing is audited.

**Suggested** `GET/PATCH /admin/me/preferences`.

---

## 6. App-event figures — screen 10 Analytics **(designer-flagged)**

Product views and cart adds. No endpoint, and no event collection behind one.
The frames' numbers are illustrative.

**Meanwhile** omitted. The analytics page shows order-derived metrics only.

---

## 7. Voucher and flash-sale performance — screens 21, 22 **(designer-flagged)**

The vouchers and flash sales themselves are real (`/admin/vouchers`,
`/admin/flash-sale-events`). Their redemption and uplift *numbers* in the
frames are illustrative; `/admin/promo-analytics/*` covers some of this and
needs checking per-figure when those screens are built.

---

## 8. Vendor ID / KYC detail — screen 06 Vendor application **(designer-flagged)**

**Exists** `/admin/vendor-applications/{id}/certificate` — the business
certificate.

**Missing** the Ghana Card / ID fields the frame shows. The mobile app
collects a Ghana Card (see `odos-mobile-expo`), so this may be a matter of
exposing it on the admin read model rather than collecting anything new.

---

# Live-data problems the designers found

Not API gaps — these are bugs or bad data in production, listed in
`00 · Read me first`. Where a screen can surface one, it does.

| # | Problem | Screens | Status in this redesign |
|---|---|---|---|
| 1 | Telecel Cash payments failing — 4 of 5 attempts in 30 days | 10, 12 | **Surfaced.** The dashboard's "Paid today" note names the failing provider when a payment fails today. |
| 2 | Vendor status not syncing on cancel — ORD-210662 cancelled but still "pending" to the vendor | 05 | To do on screen 05: show one status and flag the internal mismatch. |
| 3 | Free-delivery threshold set to GH₵0, so the GH₵1 fee never applies | 09, 11 | To do on screen 09. |
| 4 | ORD-619538 paid 6 days ago, unshipped; a vendor SMS was not delivered | 02, 08, 25 | **Surfaced.** "Orders that need action" flags any order paid and unshipped past a two-day grace. |
| 5 | Avantex has no payout account and cannot withdraw | 07, 18 | Blocked by gap #1. |
| 6 | Phone numbers in a product description and a review | 03, 24 | **Surfaced.** The review queue's checklist flags contact details in listing copy (`utils/reviewChecks.ts`). |

## Three more found while building

**`/admin/products` ignores its own `status` filter.** The route declares
`status_filter: str | None = Query(default=None, alias="status")` and never
applies it. Verified against staging on 12 Dec 2026: `status=active`,
`status=pending` and `status=hidden` each returned the identical page of 14
pending + 86 active rows. Any screen that filters products by status through
the API is showing the whole catalogue. The review queue and the dashboard
now filter client-side (`getPendingProducts`), which is correct but fetches
the full catalogue to do it — worth fixing server-side.

**Two more in the dashboard aggregate:**

**`revenue_today` and `total_revenue` count failed payments.**
`admin_controller.get_admin_dashboard` sums `Order.total_amount` with no
payment-status filter, so a cancelled order with a failed payment counts as
revenue. This is the root cause of finding #1 above. The dashboard now avoids
both fields and reads the settlement ledger instead, but anything else using
them is still wrong.

**`total_stores` counts deleted drafts.** Same function, `select(count(Store.id))`
with no status filter — which is the designers' "20 vs 15" observation.
