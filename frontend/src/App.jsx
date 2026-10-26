import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'

import { Spinner } from './components/common/ui'
import AdminRoute from './routes/AdminRoute'

import AccountLayout from './layouts/AccountLayout'
import StoreLayout from './layouts/StoreLayout'
import { LoginPage, RegisterPage } from './pages/customer/AuthPages'
import CartPage from './pages/customer/CartPage'
import FindMyStrapPage from './pages/customer/FindMyStrapPage'
import HomePage from './pages/customer/HomePage'
import NotFoundPage from './pages/customer/NotFoundPage'
import ProductPage from './pages/customer/ProductPage'
import ShopPage from './pages/customer/ShopPage'
import ProtectedRoute from './routes/ProtectedRoute'

/** A page from a module that exports several, loaded when first visited. */
const page = (load, name = 'default') => lazy(() => load().then((module) => ({ default: module[name] })))

// The shopping path above (home, shop, product, Find My Strap, cart, sign in)
// is in the main bundle; every other page loads the first time it is opened.
const AccountOverviewPage = page(() => import('./pages/customer/account/AccountOverviewPage'))
const AddressesPage = page(() => import('./pages/customer/account/AddressesPage'))
const ProfilePage = page(() => import('./pages/customer/account/ProfilePage'))
const MyWatchesPage = page(() => import('./pages/customer/account/MyWatchesPage'))
const MyRequestPage = page(() => import('./pages/customer/account/SupportPages'), 'MyRequestPage')
const MyRequestsPage = page(() => import('./pages/customer/account/SupportPages'), 'MyRequestsPage')
const GuestRequestPage = page(() => import('./pages/customer/account/SupportPages'), 'GuestRequestPage')
const OrderDetailPage = page(() => import('./pages/customer/account/OrderDetailPage'))
const OrdersPage = page(() => import('./pages/customer/account/OrdersPage'))
const MyReviewsPage = page(() => import('./pages/customer/account/MyReviewsPage'))
const WishlistPage = page(() => import('./pages/customer/account/WishlistPage'))
const ContactPage = page(() => import('./pages/customer/CommunityPages'), 'ContactPage')
const GalleryPage = page(() => import('./pages/customer/CommunityPages'), 'GalleryPage')
const UnsubscribePage = page(() => import('./pages/customer/CommunityPages'), 'UnsubscribePage')
const CartRemindersOffPage = page(() => import('./pages/customer/CommunityPages'), 'CartRemindersOffPage')
const ForgotPasswordPage = page(() => import('./pages/customer/EmailLinkPages'), 'ForgotPasswordPage')
const ResetPasswordPage = page(() => import('./pages/customer/EmailLinkPages'), 'ResetPasswordPage')
const VerifyEmailPage = page(() => import('./pages/customer/EmailLinkPages'), 'VerifyEmailPage')
const CheckoutPage = page(() => import('./pages/customer/CheckoutPage'))
const MockPaymentPage = page(() => import('./pages/customer/MockPaymentPage'))
const GuestOrderPage = page(() => import('./pages/customer/TrackOrderPages'), 'GuestOrderPage')
const TrackOrderPage = page(() => import('./pages/customer/TrackOrderPages'), 'TrackOrderPage')
const BlogListPage = page(() => import('./pages/customer/ContentPages'), 'BlogListPage')
const BlogPostPage = page(() => import('./pages/customer/ContentPages'), 'BlogPostPage')
const CmsPage = page(() => import('./pages/customer/ContentPages'), 'CmsPage')
const FaqPage = page(() => import('./pages/customer/ContentPages'), 'FaqPage')
const WatchesIndexPage = page(() => import('./pages/customer/WatchPages'), 'WatchesIndexPage')
const WatchPage = page(() => import('./pages/customer/WatchPages'), 'WatchPage')
const ComparePage = page(() => import('./pages/customer/ComparePage'))
const BundlesPage = page(() => import('./pages/customer/BundlePages'), 'BundlesPage')
const BundlePage = page(() => import('./pages/customer/BundlePages'), 'BundlePage')
const LugWidthGuidePage = page(() => import('./pages/customer/LugWidthGuidePage'))
const RebornHomePage = page(() => import('./pages/customer/RebornPages'), 'RebornHomePage')
const RebornAllPage = page(() => import('./pages/customer/RebornPages'), 'RebornAllPage')
const RebornNewPage = page(() => import('./pages/customer/RebornPages'), 'RebornNewPage')
const RebornVintagePage = page(() => import('./pages/customer/RebornPages'), 'RebornVintagePage')
const RebornBrandPage = page(() => import('./pages/customer/RebornPages'), 'RebornBrandPage')
const RebornComparePage = page(() => import('./pages/customer/RebornPages'), 'RebornComparePage')
const RebornWatchPage = page(() => import('./pages/customer/RebornWatchPage'))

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
        {/* Watch Reborn (M11): watches, kept apart from the strap shop. */}
        <Route path="reborn" element={<RebornHomePage />} />
        <Route path="reborn/watches" element={<RebornAllPage />} />
        <Route path="reborn/new" element={<RebornNewPage />} />
        <Route path="reborn/vintage" element={<RebornVintagePage />} />
        <Route path="reborn/brand/:brand" element={<RebornBrandPage />} />
        <Route path="reborn/compare" element={<RebornComparePage />} />
        <Route path="reborn/watch/:slug" element={<RebornWatchPage />} />
        <Route path="pages/:slug" element={<CmsPage />} />
        <Route path="blog" element={<BlogListPage />} />
        <Route path="blog/:slug" element={<BlogPostPage />} />
        <Route path="faq" element={<FaqPage />} />
        <Route path="gallery" element={<GalleryPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="newsletter/unsubscribe" element={<UnsubscribePage />} />
        <Route path="cart-reminders/off" element={<CartRemindersOffPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        {/* Open to guests too (guest checkout, D44). */}
        <Route path="checkout" element={<CheckoutPage />} />
        <Route path="checkout/pay/:orderId" element={<MockPaymentPage />} />
        <Route path="order/:id" element={<GuestOrderPage />} />
        <Route path="track-order" element={<TrackOrderPage />} />
        <Route path="support/requests/:number" element={<GuestRequestPage />} />

        <Route element={<ProtectedRoute />}>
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
