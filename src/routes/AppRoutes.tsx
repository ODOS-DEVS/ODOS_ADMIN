import { lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { BootstrapAdminPage } from "@/pages/BootstrapAdminPage";
import { AcceptInvitationPage } from "@/pages/AcceptInvitationPage";
import { LoginPage } from "@/pages/LoginPage";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { ProtectedRoute } from "@/routes/ProtectedRoute";
import { resolveAlias } from "@/routes/routeAliases";
import { getStoredAdminPreferences } from "@/utils/adminPreferences";

// Every page behind sign-in is code-split. The login screen does not download
// the admin console to render a form; DashboardLayout provides the single
// Suspense boundary these resolve into.
const AdvancedAnalyticsPage = lazy(() => import("@/pages/AdminDashboardPage"));
/** `lazy()` for a module that exports its page by name rather than as default. */
function named<K extends string>(loader: () => Promise<Record<K, unknown>>, key: K) {
  return lazy(async () => ({ default: (await loader())[key] as React.ComponentType }));
}

const AnalyticsPage = named(() => import("@/pages/FullAnalyticsPage"), "FullAnalyticsPage");
const AuditLogPage = named(() => import("@/pages/AuditLogPage"), "AuditLogPage");
const CategoriesPage = named(() => import("@/pages/full/FullCategoriesPage"), "FullCategoriesPage");
const CategoryStudioPage = named(() => import("@/pages/full/CategoryStudioPage"), "CategoryStudioPage");
const CustomersPage = named(() => import("@/pages/FullUsersPage"), "FullUsersPage");
const CustomerDetailPage = named(() => import("@/pages/UserDetailPage"), "UserDetailPage");
const DashboardPage = named(() => import("@/pages/DashboardPage"), "DashboardPage");
const DeliveryOpsPage = named(() => import("@/pages/full/FullDeliveryOpsPage"), "FullDeliveryOpsPage");
const DeliveryPage = named(() => import("@/pages/DeliverySettingsPage"), "DeliverySettingsPage");
const FinancePage = named(() => import("@/pages/full/FullFinancePage"), "FullFinancePage");
const FlashSalesPage = named(() => import("@/pages/full/FullFlashSaleEventsPage"), "FullFlashSaleEventsPage");
const GuideVideosPage = named(() => import("@/pages/GuideVideosPage"), "GuideVideosPage");
const InboxPage = named(() => import("@/pages/full/FullSupportChatsPage"), "FullSupportChatsPage");
const MarketsPage = named(() => import("@/pages/full/FullMarketsPage"), "FullMarketsPage");
const NegotiationsPage = named(() => import("@/pages/full/FullNegotiationsPage"), "FullNegotiationsPage");
const NotificationsPage = named(() => import("@/pages/full/FullNotificationsPage"), "FullNotificationsPage");
const OrdersPage = named(() => import("@/pages/full/FullOrdersPage"), "FullOrdersPage");
const OrderDetailPage = named(() => import("@/pages/full/OrderDetailPage"), "OrderDetailPage");
const PayoutsPage = named(() => import("@/pages/full/FullPayoutsPage"), "FullPayoutsPage");
const ProductsPage = named(() => import("@/pages/full/FullProductsPage"), "FullProductsPage");
const ProductStudioPage = named(() => import("@/pages/full/ProductStudioPage"), "ProductStudioPage");
const PromoBannersPage = named(() => import("@/pages/full/FullPromoBannersPage"), "FullPromoBannersPage");
const HomepageLayoutPage = named(
  () => import("@/pages/full/FullHomepageLayoutPage"),
  "FullHomepageLayoutPage",
);
const PromoBannerStudioPage = named(() => import("@/pages/full/PromoBannerStudioPage"), "PromoBannerStudioPage");
const PromoAnalyticsPage = named(() => import("@/pages/full/FullPromoAnalyticsPage"), "FullPromoAnalyticsPage");
const CampaignsPage = named(() => import("@/pages/full/FullMerchandisingCampaignsPage"), "FullMerchandisingCampaignsPage");
const RefundsPage = named(() => import("@/pages/full/FullRefundsPage"), "FullRefundsPage");
const ReturnsPage = named(() => import("@/pages/full/FullReturnsPage"), "FullReturnsPage");
const ReviewQueuePage = named(() => import("@/pages/ReviewQueuePage"), "ReviewQueuePage");
const ReviewsPage = named(() => import("@/pages/full/FullReviewsPage"), "FullReviewsPage");
const RolesPage = named(() => import("@/pages/full/FullRolesPage"), "FullRolesPage");
const AdminsPage = named(() => import("@/pages/full/FullAdministratorsPage"), "FullAdministratorsPage");
const ServicesPage = named(() => import("@/pages/full/FullServicesPage"), "FullServicesPage");
const SettingsPage = named(() => import("@/pages/SettingsPage"), "SettingsPage");
const StoresPage = named(() => import("@/pages/full/FullStoresPage"), "FullStoresPage");
const VendorsPage = named(() => import("@/pages/full/FullVendorsPage"), "FullVendorsPage");
const VendorDetailPage = named(() => import("@/pages/full/VendorDetailPage"), "VendorDetailPage");
const VouchersPage = named(() => import("@/pages/full/FullVouchersPage"), "FullVouchersPage");

/** Several record pages share one module; this names one of them. */
const detail = <K extends keyof typeof import("@/pages/full/entityDetailPages") & string>(key: K) =>
  named(() => import("@/pages/full/entityDetailPages"), key);

const PayoutDetailPage = detail("PayoutDetailPage");
const ProductDetailPage = detail("ProductDetailPage");
const ReturnDetailPage = detail("ReturnDetailPage");
const ReviewDetailPage = detail("ReviewDetailPage");
const StoreDetailPage = detail("StoreDetailPage");
const SupportThreadDetailPage = detail("SupportThreadDetailPage");
const VendorApplicationDetailPage = detail("VendorApplicationDetailPage");
const VoucherDetailPage = detail("VoucherDetailPage");

/**
 * Sends a legacy URL to its canonical one before anything renders.
 *
 * Every path the console has ever linked to still resolves — see
 * routeAliases.ts — so a bookmark, an emailed link or a browser history entry
 * from the old two-pages-per-concept layout lands on the right screen instead
 * of on the dashboard.
 */
function AliasRedirect({ children }: { children: React.ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const canonical = resolveAlias(pathname);
  if (canonical && canonical !== pathname) {
    return <Navigate to={`${canonical}${search}${hash}`} replace />;
  }
  return <>{children}</>;
}

function LandingRedirect() {
  const { canAccessRoute } = useAdminPermissions();
  const stored = getStoredAdminPreferences().defaultLandingPage;
  // A preference saved before the re-paths still names an old URL.
  const preferred = resolveAlias(stored) ?? stored;
  const target = canAccessRoute(preferred) ? preferred : "/dashboard";
  return <Navigate to={target} replace />;
}

export function AppRoutes() {
  return (
    <AliasRedirect>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        {/* Public on purpose: the account does not exist until the token is
            accepted, so there is no session to protect this with. */}
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
        <Route path="/setup-admin" element={<BootstrapAdminPage />} />
        <Route
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<LandingRedirect />} />

          {/* Daily work */}
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/analytics/advanced" element={<AdvancedAnalyticsPage />} />
          <Route path="/review-queue" element={<ReviewQueuePage />} />
          <Route path="/review-queue/:tab" element={<ReviewQueuePage />} />
          <Route
            path="/review-queue/vendor-applications/:applicationId"
            element={<VendorApplicationDetailPage />}
          />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/delivery-ops" element={<DeliveryOpsPage />} />
          <Route path="/orders/:orderId" element={<OrderDetailPage />} />

          {/* Catalog */}
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/new" element={<ProductStudioPage />} />
          <Route path="/products/:productId" element={<ProductDetailPage />} />
          <Route path="/products/:productId/studio" element={<ProductStudioPage />} />
          <Route path="/stores" element={<StoresPage />} />
          <Route path="/stores/:storeId" element={<StoreDetailPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/categories/markets" element={<MarketsPage />} />
          <Route path="/categories/new" element={<CategoryStudioPage />} />
          <Route path="/categories/:categoryId/studio" element={<CategoryStudioPage />} />

          {/* People */}
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/customers/:userId" element={<CustomerDetailPage />} />
          <Route path="/vendors" element={<VendorsPage />} />
          <Route path="/vendors/:vendorId" element={<VendorDetailPage />} />

          {/* Money */}
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/payouts" element={<PayoutsPage />} />
          <Route path="/payouts/:payoutId" element={<PayoutDetailPage />} />
          <Route path="/refunds" element={<RefundsPage />} />
          <Route path="/refunds/returns" element={<ReturnsPage />} />
          <Route path="/refunds/returns/:returnId" element={<ReturnDetailPage />} />

          {/* Growth */}
          <Route path="/vouchers" element={<VouchersPage />} />
          <Route path="/homepage" element={<HomepageLayoutPage />} />
          <Route path="/vouchers/banners" element={<PromoBannersPage />} />
          <Route path="/vouchers/banners/new" element={<PromoBannerStudioPage />} />
          <Route path="/vouchers/banners/:bannerId" element={<PromoBannerStudioPage />} />
          <Route path="/vouchers/campaigns" element={<CampaignsPage />} />
          <Route path="/vouchers/performance" element={<PromoAnalyticsPage />} />
          <Route path="/vouchers/:voucherId" element={<VoucherDetailPage />} />
          <Route path="/flash-sales" element={<FlashSalesPage />} />
          <Route path="/negotiations" element={<NegotiationsPage />} />

          {/* Support */}
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/inbox/:threadId" element={<SupportThreadDetailPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/reviews/:reviewId" element={<ReviewDetailPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />

          {/* Settings */}
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/guides" element={<GuideVideosPage />} />
          <Route path="/delivery" element={<DeliveryPage />} />
          <Route path="/admins" element={<AdminsPage />} />
          <Route path="/admins/roles" element={<RolesPage />} />
          <Route path="/audit" element={<AuditLogPage />} />

          {/* Routed, but off the sidebar: reached from the screen that owns it. */}
          <Route path="/services" element={<ServicesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AliasRedirect>
  );
}
