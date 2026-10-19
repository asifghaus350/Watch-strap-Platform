import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import ClaimedOrdersNotice from '../components/account/ClaimedOrdersNotice'
import Footer from '../components/layout/Footer'
import CompareBar from '../components/product/CompareBar'
import Header from '../components/layout/Header'
import OfflineBanner from '../components/layout/OfflineBanner'
import { PageLoading } from '../components/common/ui'

/** Scrolls to the top on page changes (not on filter changes within a page). */
function ScrollToTop() {
  const { pathname } = useLocation()
  // Block body on purpose: newer browsers return a Promise from scrollTo,
  // and React treats any returned value as a cleanup function.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function StoreLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
      >
        Skip to content
      </a>
      <ScrollToTop />
      <Header />
      <OfflineBanner />
      <ClaimedOrdersNotice />
      <main id="main" className="flex-1">
        {/* A full screen while a page loads, so the footer does not show and then jump down. */}
        <Suspense fallback={<PageLoading className="min-h-screen" />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <CompareBar />
    </div>
  )
}
