import { Link } from 'react-router-dom'

import Icon from '../../../components/common/Icon'
import { useAuth } from '../../../context/AuthContext'
import { useCart } from '../../../context/CartContext'
import { useAddresses } from '../../../hooks/useAddresses'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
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

  const defaultAddress = addresses.items.find((address) => address.isDefault)

  return (
    <div>
      <h2 className="text-2xl">Hello, {user.name.split(' ')[0]}</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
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
      <p className="mt-8 text-sm text-muted">Order history arrives with checkout in the next release.</p>
    </div>
  )
}
