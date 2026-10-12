import { Link, Route, Routes } from 'react-router-dom'

import AdminLayout from './AdminLayout'
import ActivityPage from './pages/ActivityPage'
import CatalogSettingsPage from './pages/CatalogSettingsPage'
import { GalleryAdminPage, SubscribersPage, SupportInboxPage, SupportRequestAdminPage } from './pages/CommunityAdminPages'
import CompatibilityPage from './pages/CompatibilityPage'
import { BlogAdminPage, FaqAdminPage, PagesAdminPage } from './pages/ContentAdminPages'
import CouponsPage from './pages/CouponsPage'
import CustomerDetailPage from './pages/CustomerDetailPage'
import CustomersPage from './pages/CustomersPage'
import DashboardPage from './pages/DashboardPage'
import HomepagePage from './pages/HomepagePage'
import InventoryPage from './pages/InventoryPage'
import OrderDetailPage from './pages/OrderDetailPage'
import OrdersPage from './pages/OrdersPage'
import ProductEditorPage from './pages/ProductEditorPage'
import ProductsPage from './pages/ProductsPage'
import PromotionsPage from './pages/PromotionsPage'
import BundlesPage from './pages/BundlesPage'
import ReportsPage from './pages/ReportsPage'
import ReviewsPage from './pages/ReviewsPage'
import StoreSettingsPage from './pages/StoreSettingsPage'
import WatchesPage from './pages/WatchesPage'

function AdminNotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl">Page not found</h1>
      <Link to="/admin" className="mt-4 inline-block text-sm font-medium underline underline-offset-2">
        Back to the dashboard
      </Link>
    </div>
  )
}

/**
 * Every /admin screen. Loaded as a separate bundle, so customers never
 * download the admin code.
 */
export default function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="coupons" element={<CouponsPage />} />
        <Route path="promotions" element={<PromotionsPage />} />
        <Route path="sets" element={<BundlesPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="support" element={<SupportInboxPage />} />
        <Route path="support/:id" element={<SupportRequestAdminPage />} />
        <Route path="gallery" element={<GalleryAdminPage />} />
        <Route path="newsletter" element={<SubscribersPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:id" element={<ProductEditorPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="catalog" element={<CatalogSettingsPage />} />
        <Route path="watches" element={<WatchesPage />} />
        <Route path="compatibility" element={<CompatibilityPage />} />
        <Route path="pages" element={<PagesAdminPage />} />
        <Route path="blog" element={<BlogAdminPage />} />
        <Route path="faq" element={<FaqAdminPage />} />
        <Route path="settings" element={<StoreSettingsPage />} />
        <Route path="homepage" element={<HomepagePage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="*" element={<AdminNotFound />} />
      </Route>
    </Routes>
  )
}
