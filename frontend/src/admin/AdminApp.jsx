import { Link, Route, Routes } from 'react-router-dom'

import { useAuth } from '../context/AuthContext'
import { can } from '../utils/permissions'

import AdminLayout from './AdminLayout'
import ActivityPage from './pages/ActivityPage'
import SecurityPage from './pages/SecurityPage'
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
import { ReturnDetailPage, ReturnsPage } from './pages/ReturnsPages'
import ReviewsPage from './pages/ReviewsPage'
import StoreSettingsPage from './pages/StoreSettingsPage'
import WatchesPage from './pages/WatchesPage'
import { WatchEditorPage, WatchesAdminPage, WatchMakersPage } from './pages/RebornAdminPages'
import PromoTilesPage from './pages/PromoTilesPage'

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

/** A screen this staff member's role does not cover (D45). The server refuses its data too. */
function Allowed({ area, children }) {
  const { user } = useAuth()
  if (can(user, area)) return children
  return (
    <div className="py-16 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cognac">No access</p>
      <h1 className="mt-2 text-2xl">This screen is not part of your role</h1>
      <p className="mt-2 text-sm text-ink-soft">Ask the store admin if you need it.</p>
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
        <Route index element={<Allowed area="dashboard"><DashboardPage /></Allowed>} />
        <Route path="reports" element={<Allowed area="admin"><ReportsPage /></Allowed>} />
        <Route path="orders" element={<Allowed area="orders"><OrdersPage /></Allowed>} />
        <Route path="orders/:id" element={<Allowed area="orders"><OrderDetailPage /></Allowed>} />
        <Route path="returns" element={<Allowed area="orders"><ReturnsPage /></Allowed>} />
        <Route path="returns/:id" element={<Allowed area="orders"><ReturnDetailPage /></Allowed>} />
        <Route path="customers" element={<Allowed area="customers"><CustomersPage /></Allowed>} />
        <Route path="customers/:id" element={<Allowed area="customers"><CustomerDetailPage /></Allowed>} />
        <Route path="coupons" element={<Allowed area="admin"><CouponsPage /></Allowed>} />
        <Route path="promotions" element={<Allowed area="admin"><PromotionsPage /></Allowed>} />
        <Route path="sets" element={<Allowed area="catalog"><BundlesPage /></Allowed>} />
        <Route path="reviews" element={<Allowed area="reviews"><ReviewsPage /></Allowed>} />
        <Route path="support" element={<Allowed area="community"><SupportInboxPage /></Allowed>} />
        <Route path="support/:id" element={<Allowed area="community"><SupportRequestAdminPage /></Allowed>} />
        <Route path="gallery" element={<Allowed area="community"><GalleryAdminPage /></Allowed>} />
        <Route path="newsletter" element={<Allowed area="admin"><SubscribersPage /></Allowed>} />
        <Route path="products" element={<Allowed area="catalog"><ProductsPage /></Allowed>} />
        <Route path="products/:id" element={<Allowed area="catalog"><ProductEditorPage /></Allowed>} />
        <Route path="inventory" element={<Allowed area="inventory"><InventoryPage /></Allowed>} />
        <Route path="catalog" element={<Allowed area="catalog"><CatalogSettingsPage /></Allowed>} />
        <Route path="watches" element={<Allowed area="catalog"><WatchesPage /></Allowed>} />
        <Route path="reborn/watches" element={<Allowed area="catalog"><WatchesAdminPage /></Allowed>} />
        <Route path="reborn/watches/:id" element={<Allowed area="catalog"><WatchEditorPage /></Allowed>} />
        <Route path="reborn/brands" element={<Allowed area="catalog"><WatchMakersPage /></Allowed>} />
        <Route path="reborn/tiles" element={<Allowed area="catalog"><PromoTilesPage /></Allowed>} />
        <Route path="compatibility" element={<Allowed area="catalog"><CompatibilityPage /></Allowed>} />
        <Route path="pages" element={<Allowed area="admin"><PagesAdminPage /></Allowed>} />
        <Route path="blog" element={<Allowed area="admin"><BlogAdminPage /></Allowed>} />
        <Route path="faq" element={<Allowed area="admin"><FaqAdminPage /></Allowed>} />
        <Route path="settings" element={<Allowed area="admin"><StoreSettingsPage /></Allowed>} />
        <Route path="homepage" element={<Allowed area="admin"><HomepagePage /></Allowed>} />
        <Route path="activity" element={<Allowed area="admin"><ActivityPage /></Allowed>} />
        {/* Every staff member: their own two-step sign-in. */}
        <Route path="security" element={<Allowed area="dashboard"><SecurityPage /></Allowed>} />
        <Route path="*" element={<AdminNotFound />} />
      </Route>
    </Routes>
  )
}
