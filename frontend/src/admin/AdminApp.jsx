import { Link, Route, Routes } from 'react-router-dom'

import AdminLayout from './AdminLayout'
import { PENDING_SCREENS } from './navigation'
import ComingSoonPage from './pages/ComingSoonPage'
import DashboardPage from './pages/DashboardPage'
import CatalogSettingsPage from './pages/CatalogSettingsPage'
import CompatibilityPage from './pages/CompatibilityPage'
import WatchesPage from './pages/WatchesPage'
import OrderDetailPage from './pages/OrderDetailPage'
import ProductEditorPage from './pages/ProductEditorPage'
import ProductsPage from './pages/ProductsPage'
import OrdersPage from './pages/OrdersPage'
import ReportsPage from './pages/ReportsPage'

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
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:id" element={<ProductEditorPage />} />
        <Route path="catalog" element={<CatalogSettingsPage />} />
        <Route path="watches" element={<WatchesPage />} />
        <Route path="compatibility" element={<CompatibilityPage />} />
        {PENDING_SCREENS.map((screen) => (
          <Route key={screen.to} path={`${screen.to.replace('/admin/', '')}/*`} element={<ComingSoonPage screen={screen} />} />
        ))}
        <Route path="*" element={<AdminNotFound />} />
      </Route>
    </Routes>
  )
}
