import { Link, Route, Routes } from 'react-router-dom'

import AdminLayout from './AdminLayout'
import CatalogSettingsPage from './pages/CatalogSettingsPage'
import CompatibilityPage from './pages/CompatibilityPage'
import CouponsPage from './pages/CouponsPage'
import CustomerDetailPage from './pages/CustomerDetailPage'
import CustomersPage from './pages/CustomersPage'
import DashboardPage from './pages/DashboardPage'
import InventoryPage from './pages/InventoryPage'
import OrderDetailPage from './pages/OrderDetailPage'
import OrdersPage from './pages/OrdersPage'
import ProductEditorPage from './pages/ProductEditorPage'
import ProductsPage from './pages/ProductsPage'
import ReportsPage from './pages/ReportsPage'
import ReviewsPage from './pages/ReviewsPage'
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
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:id" element={<ProductEditorPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="catalog" element={<CatalogSettingsPage />} />
        <Route path="watches" element={<WatchesPage />} />
        <Route path="compatibility" element={<CompatibilityPage />} />
        <Route path="*" element={<AdminNotFound />} />
      </Route>
    </Routes>
  )
}
