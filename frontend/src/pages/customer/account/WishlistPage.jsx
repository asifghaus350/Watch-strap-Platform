import { Link } from 'react-router-dom'

import Icon from '../../../components/common/Icon'
import MyStockAlerts from '../../../components/product/MyStockAlerts'
import { Badge, Button, EmptyState, ErrorState } from '../../../components/common/ui'
import { ProductCardSkeleton } from '../../../components/product/ProductCard'
import { useToast } from '../../../context/ToastContext'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { useWishlist } from '../../../hooks/useWishlist'
import { formatPrice } from '../../../utils/format'
import { thumbnail } from '../../../utils/images'

/**
 * Wishlist items are products, not variants: "Choose options" opens the
 * product page, where colour and size are picked before adding to cart.
 */
/** Straps open on their product page; Watch Reborn watches on theirs. */
const pathOf = (item) => (item.kind === 'watch' ? `/reborn/watch/${item.slug}` : `/products/${item.slug}`)

export default function WishlistPage() {
  useDocumentTitle('Wishlist')
  const { items, isLoading, isError, error, refetch, toggle } = useWishlist()
  const toast = useToast()

  const remove = async (item) => {
    try {
      await toggle(item._id)
      toast.show(`${item.name} removed from wishlist`)
    } catch (err) {
      toast.show(err.message, { tone: 'error' })
    }
  }

  if (isError) return <ErrorState error={error} onRetry={refetch} />

  return (
    <div>
      <h2 className="text-2xl">Wishlist</h2>

      {isLoading ? (
        <div className="mt-6 grid grid-cols-2 gap-6 md:grid-cols-3">
          {[1, 2, 3].map((key) => (
            <ProductCardSkeleton key={key} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Nothing saved yet"
            text="Tap the heart on any strap or watch to keep it here for later."
            action={<Button to="/shop">Browse straps</Button>}
          />
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3">
          {items.map((item) => (
            <li key={item._id} className="flex flex-col">
              <Link to={pathOf(item)} className="relative block aspect-square overflow-hidden rounded-card bg-sand">
                {item.image ? <img src={thumbnail(item.image)} alt={item.name} className="size-full object-cover" /> : null}
                <span className="absolute left-3 top-3 flex gap-1.5">
                  {!item.available ? <Badge tone="muted">Unavailable</Badge> : null}
                  {item.available && !item.inStock ? <Badge tone="muted">Out of stock</Badge> : null}
                  {item.available && item.onSale ? <Badge tone="sale">Sale</Badge> : null}
                </span>
              </Link>
              {item.kind === 'watch' ? (
                <p className="mt-3 text-xs text-muted">{item.condition === 'vintage' ? 'Vintage watch' : 'Watch'}</p>
              ) : null}
              <p className={`${item.kind === 'watch' ? 'mt-0.5' : 'mt-3'} text-sm font-medium`}>{item.name}</p>
              {item.available ? <p className="mt-1 text-sm">From {formatPrice(item.fromPrice)}</p> : null}
              <div className="mt-3 flex items-center gap-2">
                {item.available ? (
                  <Button to={pathOf(item)} size="sm" className="flex-1">
                    {item.kind === 'watch' ? 'View watch' : 'Choose options'}
                  </Button>
                ) : (
                  <span className="flex-1 text-xs text-muted">No longer sold</span>
                )}
                <button
                  type="button"
                  onClick={() => remove(item)}
                  aria-label={`Remove ${item.name} from wishlist`}
                  className="flex size-9 items-center justify-center rounded-full border border-line hover:border-sale hover:text-sale"
                >
                  <Icon name="trash" className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <MyStockAlerts />
    </div>
  )
}
