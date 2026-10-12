import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'

import { Spinner } from './components/common/ui'
import AdminRoute from './routes/AdminRoute'

import AccountLayout from './layouts/AccountLayout'
import StoreLayout from './layouts/StoreLayout'
import AccountOverviewPage from './pages/customer/account/AccountOverviewPage'
import AddressesPage from './pages/customer/account/AddressesPage'
import ProfilePage from './pages/customer/account/ProfilePage'
import MyWatchesPage from './pages/customer/account/MyWatchesPage'
import { MyRequestPage, MyRequestsPage } from './pages/customer/account/SupportPages'
import { ContactPage, GalleryPage, UnsubscribePage } from './pages/customer/CommunityPages'
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './pages/customer/EmailLinkPages'
import OrderDetailPage from './pages/customer/account/OrderDetailPage'
import OrdersPage from './pages/customer/account/OrdersPage'
import MyReviewsPage from './pages/customer/account/MyReviewsPage'
import WishlistPage from './pages/customer/account/WishlistPage'
import { LoginPage, RegisterPage } from './pages/customer/AuthPages'
import CartPage from './pages/customer/CartPage'
import CheckoutPage from './pages/customer/CheckoutPage'
import { BlogListPage, BlogPostPage, CmsPage, FaqPage } from './pages/customer/ContentPages'
import MockPaymentPage from './pages/customer/MockPaymentPage'
import FindMyStrapPage from './pages/customer/FindMyStrapPage'
import { WatchesIndexPage, WatchPage } from './pages/customer/WatchPages'
import ComparePage from './pages/customer/ComparePage'
import { BundlePage, BundlesPage } from './pages/customer/BundlePages'
import LugWidthGuidePage from './pages/customer/LugWidthGuidePage'
import HomePage from './pages/customer/HomePage'
import NotFoundPage from './pages/customer/NotFoundPage'
import ProductPage from './pages/customer/ProductPage'
import ShopPage from './pages/customer/ShopPage'
import ProtectedRoute from './routes/ProtectedRoute'

// The admin panel is a separate bundle, downloaded only by admins.
const AdminApp = lazy(() => import('./admin/AdminApp'))

const fullPageSpinner = (
  <div className="flex min-h-screen items-center justify-center text-muted">
    <Spinner />
  </div>
)

export default function App() {
  return (
    <Routes>
      <Route element={<AdminRoute />}>
        <Route
          path="admin/*"
          element={
            <Suspense fallback={fullPageSpinner}>
              <AdminApp />
            </Suspense>
          }
        />
      </Route>

      <Route element={<StoreLayout />}>
        <Route index element={<HomePage />} />
        <Route path="shop" element={<ShopPage />} />
        <Route path="products/:slug" element={<ProductPage />} />
        <Route path="find-my-strap" element={<FindMyStrapPage />} />
        <Route path="lug-width-guide" element={<LugWidthGuidePage />} />
        <Route path="sets" element={<BundlesPage />} />
        <Route path="sets/:slug" element={<BundlePage />} />
        <Route path="watches" element={<WatchesIndexPage />} />
        <Route path="watches/:brand" element={<WatchPage />} />
        <Route path="watches/:brand/:series" element={<WatchPage />} />
        <Route path="watches/:brand/:series/:model" element={<WatchPage />} />
        <Route path="pages/:slug" element={<CmsPage />} />
        <Route path="blog" element={<BlogListPage />} />
        <Route path="blog/:slug" element={<BlogPostPage />} />
        <Route path="faq" element={<FaqPage />} />
        <Route path="gallery" element={<GalleryPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="newsletter/unsubscribe" element={<UnsubscribePage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="checkout/pay/:orderId" element={<MockPaymentPage />} />
          <Route path="account" element={<AccountLayout />}>
            <Route index element={<AccountOverviewPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
            <Route path="reviews" element={<MyReviewsPage />} />
            <Route path="wishlist" element={<WishlistPage />} />
            <Route path="addresses" element={<AddressesPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="watches" element={<MyWatchesPage />} />
            <Route path="support" element={<MyRequestsPage />} />
            <Route path="support/:id" element={<MyRequestPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
