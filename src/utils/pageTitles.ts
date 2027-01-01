/** Presentation-only route titles for the global top header. */
export function resolvePageTitle(pathname: string): string {
  if (pathname.startsWith("/users/full/")) return "User profile";
  if (pathname.startsWith("/users/full")) return "Users";
  if (pathname.startsWith("/orders/full/")) return "Order detail";
  if (pathname.startsWith("/orders/full")) return "Orders";
  if (pathname.startsWith("/vendors/full/")) return "Vendor profile";
  if (pathname.startsWith("/vendors/full")) return "Vendors";
  if (pathname.startsWith("/vendor-applications/full/")) return "Application detail";
  if (pathname.startsWith("/vendor-applications/full")) return "Vendor applications";
  if (pathname.startsWith("/products/full")) return "Products";
  if (pathname.startsWith("/stores/full")) return "Stores";
  if (pathname.startsWith("/dashboard")) return "Dashboard";
  if (pathname.startsWith("/analytics-dashboard")) return "Analytics dashboard";
  if (pathname.startsWith("/analytics")) return "Analytics";
  if (pathname.startsWith("/audit")) return "Audit log";
  if (pathname.startsWith("/email-outbox")) return "Email outbox";
  if (pathname.startsWith("/settings")) return "Settings";
  if (pathname.startsWith("/finance/full")) return "Finance";
  if (pathname.startsWith("/payouts")) return "Payouts";
  if (pathname.startsWith("/support-chats/full")) return "Support chats";
  if (pathname.startsWith("/returns/full")) return "Returns";
  if (pathname.startsWith("/reviews/full")) return "Reviews";
  if (pathname.startsWith("/reports")) return "Reports";
  if (pathname.startsWith("/notifications/full")) return "Notifications";
  if (pathname.startsWith("/delivery-settings")) return "Shopper delivery fees";
  if (pathname.startsWith("/delivery/deliveries/")) return "Delivery detail";
  if (pathname.startsWith("/delivery/deliveries")) return "Deliveries";
  if (pathname.startsWith("/delivery/trips")) return "Trips";
  if (pathname.startsWith("/delivery/alerts")) return "Rider alerts";
  if (pathname.startsWith("/delivery/riders/applications")) return "Rider applications";
  if (pathname.startsWith("/delivery/applications/")) return "Rider application";
  if (pathname.startsWith("/delivery/riders/")) return "Rider profile";
  if (pathname.startsWith("/delivery/riders")) return "Riders";
  if (pathname.startsWith("/delivery/vendors")) return "Vendor fleets";
  if (pathname.startsWith("/delivery/zones")) return "Zones & pricing";
  if (pathname.startsWith("/delivery/payouts")) return "Rider payouts";
  if (pathname.startsWith("/delivery")) return "Delivery";
  if (pathname.startsWith("/orders/delivery-ops")) return "Order pipeline";
  if (pathname.startsWith("/services")) return "Service marketplace";
  if (pathname.startsWith("/merchandising-campaigns")) return "Campaigns";
  if (pathname.startsWith("/promo-analytics")) return "Promo performance";
  if (pathname.startsWith("/refunds")) return "Refunds & cancellations";
  if (pathname.startsWith("/roles")) return "Roles & permissions";
  if (pathname.startsWith("/analytics-dashboard")) return "Analytics dashboard";
  if (pathname.startsWith("/delivery-ops")) return "Delivery operations";
  if (pathname.startsWith("/resources/guided-videos")) return "Guided videos";
  if (pathname.startsWith("/resources")) return "Resources";
  if (pathname.startsWith("/guide-videos")) return "Guided videos";
  if (pathname.startsWith("/users")) return "Users";
  if (pathname.startsWith("/orders")) return "Orders";

  const segment = pathname.split("/").filter(Boolean)[0];
  if (!segment) return "Dashboard";
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
