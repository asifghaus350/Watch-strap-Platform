import { Link } from 'react-router-dom'

import Icon from '../../../components/common/Icon'
import RecentlyViewed from '../../../components/product/RecentlyViewed'
import { ErrorState } from '../../../components/common/ui'
import { useAuth } from '../../../context/AuthContext'
import { useCart } from '../../../context/CartContext'
import { useAddresses } from '../../../hooks/useAddresses'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useOrders } from '../../../hooks/useOrders'
import { ORDER_STATUS } from '../../../utils/orders'
import { useWishlist } from '../../../hooks/useWishlist'

function Tile({ to, icon, title, value }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-4 rounded-card border border-line bg-surface p-5 transition hover:border-ink"
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-sand">
        <Icon name={icon} />
      </span>
      <span>
        <span className="block text-sm text-muted">{title}</span>
        <span className="block font-medium">{value}</span>
      </span>
    </Link>
  )
}

export default function AccountOverviewPage() {
  useDocumentTitle('My account')
  const { user } = useAuth()
  const { count } = useCart()
  const wishlist = useWishlist()
  const addresses = useAddresses()

  const orders = useOrders(1)
  const latest = orders.data?.data[0]

  const defaultAddress = addresses.items.find((address) => address.isDefault)
  // Without these the tiles would claim "No orders yet" or "0 saved".
  const failed = [orders, wishlist, addresses].find((query) => query.isError)

  return (
    <div>
      <h2 className="text-2xl">Hello, {user.name.split(' ')[0]}</h2>
      {failed ? (
        <div className="mt-6">
          <ErrorState
            error={failed.error}
            onRetry={() => [orders, wishlist, addresses].filter((query) => query.isError).forEach((query) => query.refetch())}
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Tile
            to={latest ? `/account/orders/${latest._id}` : '/account/orders'}
            icon="box"
            title={latest ? `Latest order · ${latest.orderNumber}` : 'Orders'}
            value={latest ? ORDER_STATUS[latest.orderStatus].label : orders.isLoading ? '…' : 'No orders yet'}
          />
          <Tile to="/cart" icon="bag" title="Cart" value={`${count} ${count === 1 ? 'item' : 'items'}`} />
          <Tile
            to="/account/wishlist"
            icon="heart"
            title="Wishlist"
            value={`${wishlist.items.length} saved`}
          />
          <Tile
            to="/account/addresses"
            icon="pin"
            title="Default address"
            value={defaultAddress ? `${defaultAddress.city}, ${defaultAddress.postalCode}` : 'Not set'}
          />
        </div>
      )}
      {orders.data?.meta.total > 0 ? (
        <p className="mt-8 text-sm">
          <Link to="/account/orders" className="font-medium underline underline-offset-2">
            View all {orders.data.meta.total} orders
          </Link>
        </p>
      ) : null}
      <RecentlyViewed limit={4} />
    </div>
  )
}
