import { lazy } from "react";
import { Route } from "react-router-dom";

import {
  PayoutDetailPage,
  ProductDetailPage,
  ReturnDetailPage,
  ReviewDetailPage,
  StoreDetailPage,
  SupportThreadDetailPage,
  VendorApplicationDetailPage,
  VoucherDetailPage,
} from "@/pages/full/entityDetailPages";


// Every page behind sign-in is code-split. The login screen no longer
// downloads the entire admin console just to render a form; DashboardLayout
// provides the single Suspense boundary these resolve into.
const FullAnalyticsPage = lazy(() =>
  import("@/pages/FullAnalyticsPage").then((module) => ({ default: module.FullAnalyticsPage })),
);
const CategoryStudioPage = lazy(() =>
  import("@/pages/full/CategoryStudioPage").then((module) => ({ default: module.CategoryStudioPage })),
);
const FullCategoriesPage = lazy(() =>
  import("@/pages/full/FullCategoriesPage").then((module) => ({ default: module.FullCategoriesPage })),
);
const ProductStudioPage = lazy(() =>
  import("@/pages/full/ProductStudioPage").then((module) => ({ default: module.ProductStudioPage })),
);
const FullFinancePage = lazy(() =>
  import("@/pages/full/FullFinancePage").then((module) => ({ default: module.FullFinancePage })),
);
const FullServicesPage = lazy(() =>
  import("@/pages/full/FullServicesPage").then((module) => ({ default: module.FullServicesPage })),
);
const FullFlashSaleEventsPage = lazy(() =>
  import("@/pages/full/FullFlashSaleEventsPage").then((module) => ({ default: module.FullFlashSaleEventsPage })),
);
const FullNegotiationsPage = lazy(() =>
  import("@/pages/full/FullNegotiationsPage").then((module) => ({ default: module.FullNegotiationsPage })),
);
const FullRefundsPage = lazy(() =>
  import("@/pages/full/FullRefundsPage").then((module) => ({ default: module.FullRefundsPage })),
);
const FullAdministratorsPage = lazy(() =>
  import("@/pages/full/FullAdministratorsPage").then((module) => ({
    default: module.FullAdministratorsPage,
  })),
);
const FullRolesPage = lazy(() =>
  import("@/pages/full/FullRolesPage").then((module) => ({ default: module.FullRolesPage })),
);
const FullMerchandisingCampaignsPage = lazy(() =>
  import("@/pages/full/FullMerchandisingCampaignsPage").then((module) => ({ default: module.FullMerchandisingCampaignsPage })),
);
const FullMarketsPage = lazy(() =>
  import("@/pages/full/FullMarketsPage").then((module) => ({ default: module.FullMarketsPage })),
);
const FullDeliveryOpsPage = lazy(() =>
  import("@/pages/full/FullDeliveryOpsPage").then((module) => ({ default: module.FullDeliveryOpsPage })),
);
const FullNotificationsPage = lazy(() =>
  import("@/pages/full/FullNotificationsPage").then((module) => ({ default: module.FullNotificationsPage })),
);
const FullOrdersPage = lazy(() =>
  import("@/pages/full/FullOrdersPage").then((module) => ({ default: module.FullOrdersPage })),
);
const FullPayoutsPage = lazy(() =>
  import("@/pages/full/FullPayoutsPage").then((module) => ({ default: module.FullPayoutsPage })),
);
const FullProductsPage = lazy(() =>
  import("@/pages/full/FullProductsPage").then((module) => ({ default: module.FullProductsPage })),
);
const FullPromoAnalyticsPage = lazy(() =>
  import("@/pages/full/FullPromoAnalyticsPage").then((module) => ({ default: module.FullPromoAnalyticsPage })),
);
const FullPromoBannersPage = lazy(() =>
  import("@/pages/full/FullPromoBannersPage").then((module) => ({ default: module.FullPromoBannersPage })),
);
const PromoBannerStudioPage = lazy(() =>
  import("@/pages/full/PromoBannerStudioPage").then((module) => ({ default: module.PromoBannerStudioPage })),
);
const FullReturnsPage = lazy(() =>
  import("@/pages/full/FullReturnsPage").then((module) => ({ default: module.FullReturnsPage })),
);
const FullReviewsPage = lazy(() =>
  import("@/pages/full/FullReviewsPage").then((module) => ({ default: module.FullReviewsPage })),
);
const FullReportsPage = lazy(() =>
  import("@/pages/full/FullReportsPage").then((module) => ({ default: module.FullReportsPage })),
);
const FullStoresPage = lazy(() =>
  import("@/pages/full/FullStoresPage").then((module) => ({ default: module.FullStoresPage })),
);
const FullSupportChatsPage = lazy(() =>
  import("@/pages/full/FullSupportChatsPage").then((module) => ({ default: module.FullSupportChatsPage })),
);
const FullUsersPage = lazy(() =>
  import("@/pages/FullUsersPage").then((module) => ({ default: module.FullUsersPage })),
);
const FullVendorApplicationsPage = lazy(() =>
  import("@/pages/full/FullVendorApplicationsPage").then((module) => ({ default: module.FullVendorApplicationsPage })),
);
const FullVendorsPage = lazy(() =>
  import("@/pages/full/FullVendorsPage").then((module) => ({ default: module.FullVendorsPage })),
);
const FullVouchersPage = lazy(() =>
  import("@/pages/full/FullVouchersPage").then((module) => ({ default: module.FullVouchersPage })),
);
const OrderDetailPage = lazy(() =>
  import("@/pages/full/OrderDetailPage").then((module) => ({ default: module.OrderDetailPage })),
);
const VendorDetailPage = lazy(() =>
  import("@/pages/full/VendorDetailPage").then((module) => ({ default: module.VendorDetailPage })),
);
const UserDetailPage = lazy(() =>
  import("@/pages/UserDetailPage").then((module) => ({ default: module.UserDetailPage })),
);

// The Delivery area: one shell (header + tabs) around the list pages;
// detail pages sit outside it with their own back-link header.
const DeliveryLayout = lazy(() =>
  import("@/pages/delivery/DeliveryLayout").then((module) => ({ default: module.DeliveryLayout })),
);
const DeliveryIndexRedirect = lazy(() =>
  import("@/pages/delivery/DeliveryLayout").then((module) => ({ default: module.DeliveryIndexRedirect })),
);
const DeliveryOverviewPage = lazy(() =>
  import("@/pages/delivery/DeliveryOverviewPage").then((module) => ({ default: module.DeliveryOverviewPage })),
);
const DeliveriesPage = lazy(() =>
  import("@/pages/delivery/DeliveriesPage").then((module) => ({ default: module.DeliveriesPage })),
);
const TripsPage = lazy(() =>
  import("@/pages/delivery/TripsPage").then((module) => ({ default: module.TripsPage })),
);
const RiderAlertsPage = lazy(() =>
  import("@/pages/delivery/RiderAlertsPage").then((module) => ({ default: module.RiderAlertsPage })),
);
const DeliveryDetailPage = lazy(() =>
  import("@/pages/delivery/DeliveryDetailPage").then((module) => ({ default: module.DeliveryDetailPage })),
);
const RidersPage = lazy(() =>
  import("@/pages/delivery/RidersPage").then((module) => ({ default: module.RidersPage })),
);
const RiderApplicationsPage = lazy(() =>
  import("@/pages/delivery/RidersPage").then((module) => ({ default: module.RiderApplicationsPage })),
);
const RiderDetailPage = lazy(() =>
  import("@/pages/delivery/RiderDetailPage").then((module) => ({ default: module.RiderDetailPage })),
);
const RiderApplicationDetailPage = lazy(() =>
  import("@/pages/delivery/RiderApplicationDetailPage").then((module) => ({
    default: module.RiderApplicationDetailPage,
  })),
);
const VendorFleetsPage = lazy(() =>
  import("@/pages/delivery/VendorFleetsPage").then((module) => ({ default: module.VendorFleetsPage })),
);
const ZonesPage = lazy(() =>
  import("@/pages/delivery/ZonesPage").then((module) => ({ default: module.ZonesPage })),
);
const RiderPayoutsPage = lazy(() =>
  import("@/pages/delivery/RiderPayoutsPage").then((module) => ({ default: module.RiderPayoutsPage })),
);

export function AdminFullRoutes() {
  return (
    <>
      <Route path="/analytics/full" element={<FullAnalyticsPage />} />
      <Route path="/users/full" element={<FullUsersPage />} />
      <Route path="/users/full/:userId" element={<UserDetailPage />} />
      <Route path="/orders/full" element={<FullOrdersPage />} />
      <Route path="/orders/delivery-ops" element={<FullDeliveryOpsPage />} />
      <Route path="/delivery" element={<DeliveryLayout />}>
        <Route index element={<DeliveryIndexRedirect />} />
        <Route path="overview" element={<DeliveryOverviewPage />} />
        <Route path="deliveries" element={<DeliveriesPage />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="alerts" element={<RiderAlertsPage />} />
        <Route path="riders" element={<RidersPage />} />
        <Route path="riders/applications" element={<RiderApplicationsPage />} />
        <Route path="vendors" element={<VendorFleetsPage />} />
        <Route path="zones" element={<ZonesPage />} />
        <Route path="payouts" element={<RiderPayoutsPage />} />
      </Route>
      <Route path="/delivery/deliveries/:deliveryId" element={<DeliveryDetailPage />} />
      <Route path="/delivery/riders/:courierId" element={<RiderDetailPage />} />
      <Route path="/delivery/applications/:applicationId" element={<RiderApplicationDetailPage />} />
      <Route path="/orders/full/:orderId" element={<OrderDetailPage />} />
      <Route path="/vendors/full" element={<FullVendorsPage />} />
      <Route path="/vendors/full/:vendorId" element={<VendorDetailPage />} />
      <Route path="/vendor-applications/full" element={<FullVendorApplicationsPage />} />
      <Route path="/vendor-applications/full/:applicationId" element={<VendorApplicationDetailPage />} />
      <Route path="/stores/full" element={<FullStoresPage />} />
      <Route path="/stores/full/:storeId" element={<StoreDetailPage />} />
      <Route path="/products/full" element={<FullProductsPage />} />
      <Route path="/products/full/new" element={<ProductStudioPage />} />
      <Route path="/products/full/:productId/studio" element={<ProductStudioPage />} />
      <Route path="/products/full/:productId" element={<ProductDetailPage />} />
      <Route path="/finance/full" element={<FullFinancePage />} />
      <Route path="/payouts/full" element={<FullPayoutsPage />} />
      <Route path="/payouts/full/:payoutId" element={<PayoutDetailPage />} />
      <Route path="/returns/full" element={<FullReturnsPage />} />
      <Route path="/returns/full/:returnId" element={<ReturnDetailPage />} />
      <Route path="/reviews/full" element={<FullReviewsPage />} />
      <Route path="/reviews/full/:reviewId" element={<ReviewDetailPage />} />
      <Route path="/reports/full" element={<FullReportsPage />} />
      <Route path="/vouchers/full" element={<FullVouchersPage />} />
      <Route path="/vouchers/full/:voucherId" element={<VoucherDetailPage />} />
      <Route path="/markets/full" element={<FullMarketsPage />} />
      <Route path="/categories/full" element={<FullCategoriesPage />} />
      <Route path="/categories/full/new" element={<CategoryStudioPage />} />
      <Route path="/categories/full/:categoryId/studio" element={<CategoryStudioPage />} />
      <Route path="/promo-banners/full" element={<FullPromoBannersPage />} />
      <Route path="/promo-banners/full/new" element={<PromoBannerStudioPage />} />
      <Route path="/promo-banners/full/:bannerId/studio" element={<PromoBannerStudioPage />} />
      <Route path="/services/full" element={<FullServicesPage />} />
      <Route path="/flash-sale-events/full" element={<FullFlashSaleEventsPage />} />
      <Route path="/merchandising-campaigns/full" element={<FullMerchandisingCampaignsPage />} />
      <Route path="/negotiations/full" element={<FullNegotiationsPage />} />
      <Route path="/refunds/full" element={<FullRefundsPage />} />
      <Route path="/administrators/full" element={<FullAdministratorsPage />} />
      <Route path="/roles/full" element={<FullRolesPage />} />
      <Route path="/promo-analytics/full" element={<FullPromoAnalyticsPage />} />
      <Route path="/support-chats/full" element={<FullSupportChatsPage />} />
      <Route path="/support-chats/full/:threadId" element={<SupportThreadDetailPage />} />
      <Route path="/notifications/full" element={<FullNotificationsPage />} />
    </>
  );
}
