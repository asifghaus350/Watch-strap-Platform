import { Route, Routes } from 'react-router-dom'

import AccountLayout from './layouts/AccountLayout'
import StoreLayout from './layouts/StoreLayout'
import AccountOverviewPage from './pages/customer/account/AccountOverviewPage'
import AddressesPage from './pages/customer/account/AddressesPage'
import OrderDetailPage from './pages/customer/account/OrderDetailPage'
import OrdersPage from './pages/customer/account/OrdersPage'
import WishlistPage from './pages/customer/account/WishlistPage'
import { LoginPage, RegisterPage } from './pages/customer/AuthPages'
import CartPage from './pages/customer/CartPage'
import CheckoutPage from './pages/customer/CheckoutPage'
import MockPaymentPage from './pages/customer/MockPaymentPage'
import FindMyStrapPage from './pages/customer/FindMyStrapPage'
import HomePage from './pages/customer/HomePage'
import NotFoundPage from './pages/customer/NotFoundPage'
import ProductPage from './pages/customer/ProductPage'
import ShopPage from './pages/customer/ShopPage'
import ProtectedRoute from './routes/ProtectedRoute'

export default function App() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route index element={<HomePage />} />
        <Route path="shop" element={<ShopPage />} />
        <Route path="products/:slug" element={<ProductPage />} />
        <Route path="find-my-strap" element={<FindMyStrapPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="checkout/pay/:orderId" element={<MockPaymentPage />} />
          <Route path="account" element={<AccountLayout />}>
            <Route index element={<AccountOverviewPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
            <Route path="wishlist" element={<WishlistPage />} />
            <Route path="addresses" element={<AddressesPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
