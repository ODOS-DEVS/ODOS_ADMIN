/**
 * Specific actions the admin UI offers, and the permission codes the API
 * checks for each (any one of them is enough).
 *
 * Module access (`ROUTE_FEATURES`) decides which pages render; it cannot say
 * whether a button on that page will work. After SEC-001 the API checks the
 * action permission on every write, so a role that can open a page — e.g. a
 * Review & Moderation Manager with only `services.view` — got a raw 403 toast
 * from every button on it. Each control now asks `allows(action)` first and,
 * where it can't be used, the page says why in plain words.
 *
 * Keep in step with the backend guards listed in
 * docs/qa/security/SEC-001-fix-inventory.md. The API stays the boundary; this
 * only decides what is offered.
 */
export const ADMIN_ACTIONS = {
  ordersUpdateStatus: {
    anyOf: ["orders.update"],
    reason: "Changing an order's status needs the Update orders permission.",
  },
  ordersCancel: {
    anyOf: ["orders.cancel"],
    reason: "Cancelling an order starts a refund, so it needs the Cancel orders permission.",
  },
  segmentsExport: {
    anyOf: ["users.export"],
    reason:
      "Exporting a customer list needs the Export users permission. It is deliberately not in any built-in role, so ask a super admin to grant it.",
  },
  customersViewContact: {
    anyOf: ["users.view_sensitive_information"],
    reason: "Names and e-mail addresses need the View sensitive information permission.",
  },
  servicesManageCategories: {
    anyOf: ["services.manage_categories"],
    reason: "Adding, editing or hiding service categories needs the Manage service categories permission.",
  },
  servicesModerate: {
    anyOf: ["services.moderate"],
    reason: "Approving, pausing or rejecting service listings needs the Moderate services permission.",
  },
  servicesVerifyProviders: {
    anyOf: ["services.approve_providers", "vendors.approve"],
    reason: "Verifying or deciding on service providers needs the Approve providers permission.",
  },
  servicesViewBookings: {
    anyOf: ["services.resolve_disputes", "finance.view_dashboard"],
    reason: "Bookings and disputes are visible to the services dispute desk and finance only.",
  },
  servicesSettleDisputes: {
    anyOf: ["services.resolve_disputes", "finance.approve_refunds"],
    reason:
      "Settling a dispute moves held money, so it needs the Resolve service disputes or Approve refunds permission.",
  },
  reviewsModerate: {
    anyOf: ["reviews.moderate"],
    reason: "Acting on a report needs the Moderate content permission. You can still read it.",
  },
  productsHide: {
    anyOf: ["products.unpublish", "products.reject"],
    reason: "Hiding a product needs the Unpublish products permission.",
  },
  guidesManage: {
    anyOf: ["guides.manage"],
    reason: "Adding, editing or removing guide videos needs the Manage guides permission.",
  },
  resourcesManage: {
    anyOf: ["resources.manage"],
    reason:
      "Creating, editing, publishing or arranging Resources needs the Manage resources permission. You can still look around.",
  },
  homepageEditDraft: {
    anyOf: ["promotions.update"],
    reason: "Editing the homepage draft needs the Update promotions permission.",
  },
  homepagePublish: {
    anyOf: ["promotions.publish"],
    reason: "Publishing or restoring the homepage needs the Publish promotions permission.",
  },
  deliveryView: {
    anyOf: ["delivery.view"],
    reason: "Seeing deliveries, riders and zones needs the View deliveries permission.",
  },
  deliveryAssign: {
    anyOf: ["delivery.assign"],
    reason: "Assigning, taking off or cancelling a rider's delivery needs the Assign deliveries permission.",
  },
  deliveryHandleAlerts: {
    anyOf: ["delivery.assign"],
    reason: "Sending another rider or closing an alert needs the Assign deliveries permission. You can still call them.",
  },
  deliveryManagePersonnel: {
    anyOf: ["delivery.manage_personnel"],
    reason: "Approving rider applications and suspending riders needs the Manage delivery personnel permission.",
  },
  deliveryManageSettings: {
    anyOf: ["delivery.manage_settings"],
    reason: "Changing zones, rider pay, shopper delivery fees or a store's delivery mode needs the Manage delivery settings permission.",
  },
  deliveryViewCustomer: {
    anyOf: ["delivery.view_proof", "orders.view_customer_details"],
    reason: "The customer's full address needs the View delivery proof or View customer details permission.",
  },
} as const satisfies Record<string, { anyOf: readonly string[]; reason: string }>;

export type AdminAction = keyof typeof ADMIN_ACTIONS;

/** What a table cell shows when the API withheld a customer's name or e-mail. */
export const HIDDEN_CONTACT_LABEL = "Hidden — needs permission to view customer details";

/** While the server's answer is in flight nothing is offered, and this is the reason given. */
export const CHECKING_PERMISSIONS = "Checking your permissions…";

/** Why `action` is unavailable, or `null` when it is allowed. */
export function actionDeniedReason(
  action: AdminAction,
  hasAny: (...codes: string[]) => boolean,
  permissionsKnown: boolean,
): string | null {
  if (!permissionsKnown) return CHECKING_PERMISSIONS;
  const rule = ADMIN_ACTIONS[action];
  return hasAny(...rule.anyOf) ? null : rule.reason;
}

/** A contact field the API may have nulled for lack of `users.view_sensitive_information`. */
export function contactOrHidden(value: string | null | undefined): string {
  return value && value.trim() ? value : HIDDEN_CONTACT_LABEL;
}
