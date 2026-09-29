import { Route, Routes } from 'react-router-dom'

import StoreLayout from './layouts/StoreLayout'
import { LoginPage, RegisterPage } from './pages/customer/AuthPages'
import FindMyStrapPage from './pages/customer/FindMyStrapPage'
import HomePage from './pages/customer/HomePage'
import NotFoundPage from './pages/customer/NotFoundPage'
import ProductPage from './pages/customer/ProductPage'
import ShopPage from './pages/customer/ShopPage'

export default function App() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route index element={<HomePage />} />
        <Route path="shop" element={<ShopPage />} />
        <Route path="products/:slug" element={<ProductPage />} />
        <Route path="find-my-strap" element={<FindMyStrapPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
