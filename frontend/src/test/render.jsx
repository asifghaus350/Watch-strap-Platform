import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import { AuthProvider } from '../context/AuthContext'
import { CartProvider } from '../context/CartContext'
import { ToastProvider } from '../context/ToastContext'

/** Exposes the current URL to assertions. */
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>
}

/**
 * Renders UI with the app's providers. `path` is the route pattern the
 * element is mounted on, `url` the address to start at.
 */
export function renderWithProviders(ui, { url = '/', path = '*' } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <AuthProvider>
          <CartProvider>
            <ToastProvider>
              <Routes>
                <Route path={path} element={ui} />
                <Route path="*" element={<p>Other page</p>} />
              </Routes>
              <LocationProbe />
            </ToastProvider>
          </CartProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

export const envelope = (data, meta) => Promise.resolve({ success: true, data, ...(meta ? { meta } : {}) })
