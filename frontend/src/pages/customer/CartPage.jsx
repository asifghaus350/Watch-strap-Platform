import { useState } from 'react'
import { Link } from 'react-router-dom'

import { GiftLine, PromotionHints, PromotionRows } from '../../components/cart/Promotions'
import Icon from '../../components/common/Icon'
import QuantityStepper from '../../components/common/QuantityStepper'
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice, pluralize } from '../../utils/format'
import { thumbnail } from '../../utils/images'

const ISSUE_TEXT = {
  unavailable: 'No longer available. Remove it to continue.',
  out_of_stock: 'Out of stock. Remove it or check back later.',
  limited_stock: (line) => `Only ${line.maxQuantity} left. Lower the quantity to continue.`,
}

function CartLine({ line }) {
  const { updateQuantity, removeItem } = useCart()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const run = async (action) => {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const issue = line.issue ? ISSUE_TEXT[line.issue] : null
  // Watches (M11) have their own page.
  const productHref = line.product ? `${line.kind === 'watch' ? '/reborn/watch' : '/products'}/${line.product.slug}?variant=${line.variantId}` : null

  return (
    <li className={`flex gap-4 py-6 ${busy ? 'opacity-60' : ''}`}>
      <div className="size-24 shrink-0 overflow-hidden rounded-lg bg-sand sm:size-28">
        {line.image ? <img src={thumbnail(line.image)} alt="" className="size-full object-cover" /> : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex justify-between gap-4">
          <div className="min-w-0">
            {productHref ? (
              <Link to={productHref} className="font-medium hover:underline">
                {line.product.name}
              </Link>
            ) : (
              <p className="font-medium">Unavailable strap</p>
            )}
            <p className="mt-1 text-sm text-muted">
              {[line.color?.name, line.size].filter(Boolean).join(' · ')}
            </p>
          </div>
          <p className="shrink-0 text-right font-medium">
            {line.issue ? <span className="text-muted">—</span> : formatPrice(line.lineTotal)}
          </p>
        </div>

        {issue ? (
          <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-sale">
            <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
            {typeof issue === 'function' ? issue(line) : issue}
          </p>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          {line.issue === 'unavailable' || line.issue === 'out_of_stock' ? (
            <span />
          ) : (
            <QuantityStepper
              size="sm"
              value={line.quantity}
              max={Math.max(line.maxQuantity, 1)}
              disabled={busy}
              label={`Quantity for ${line.product?.name || 'item'}`}
              onChange={(quantity) => run(() => updateQuantity(line.variantId, quantity))}
            />
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => removeItem(line.variantId))}
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-sale"
          >
            <Icon name="trash" className="size-4" />
            Remove
          </button>
        </div>
      </div>
    </li>
  )
}

function Summary({ summary }) {
  const { isAuthenticated } = useAuth()
  const progress = summary.freeShippingThreshold
    ? Math.min(100, (summary.subtotal / summary.freeShippingThreshold) * 100)
    : 100

  return (
    <aside className="rounded-card border border-line bg-surface p-6 lg:sticky lg:top-44">
      <h2 className="font-sans text-lg font-semibold">Order summary</h2>

      {summary.subtotal > 0 ? (
        <div className="mt-4 rounded-lg bg-forest-soft/60 p-3 text-sm">
          <p className="text-forest">
            {summary.amountToFreeShipping > 0 ? (
              <>
                Add <strong>{formatPrice(summary.amountToFreeShipping)}</strong> more for free delivery
              </>
            ) : (
              <strong>You get free delivery</strong>
            )}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      ) : null}

      <PromotionHints hints={summary.promotionHints} />

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-soft">Subtotal ({pluralize(summary.itemCount, 'item')})</dt>
          <dd>{formatPrice(summary.subtotal)}</dd>
        </div>
        <PromotionRows summary={summary} />
        <div className="flex justify-between">
          <dt className="text-ink-soft">Delivery</dt>
          <dd>{summary.shipping === 0 ? 'Free' : formatPrice(summary.shipping)}</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(summary.total)}</dd>
        </div>
      </dl>
      <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

      {summary.hasIssues ? (
        <>
          <Button size="lg" variant="accent" className="mt-6 w-full" disabled>
            Checkout
          </Button>
          <p className="mt-3 text-xs text-sale">Some items need attention before checkout.</p>
        </>
      ) : isAuthenticated ? (
        <Button to="/checkout" size="lg" variant="accent" className="mt-6 w-full">
          Checkout
        </Button>
      ) : (
        <>
          <Button to="/login" state={{ from: '/checkout' }} size="lg" variant="accent" className="mt-6 w-full">
            Sign in to check out
          </Button>
          <Button to="/checkout" size="lg" variant="outline" className="mt-3 w-full">
            Check out as a guest
          </Button>
          <p className="mt-3 text-center text-xs text-muted">
            New here?{' '}
            <Link to="/register" state={{ from: '/checkout' }} className="font-medium text-ink underline underline-offset-2">
              Create an account
            </Link>{' '}
            — your cart comes with you.
          </p>
        </>
      )}
    </aside>
  )
}

export default function CartPage() {
  useDocumentTitle('Your cart')
  const { cart, isLoading, isError, error, refetch } = useCart()

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl sm:text-4xl">Your cart</h1>

      {isError ? (
        <div className="mt-8">
          <ErrorState error={error} onRetry={refetch} />
        </div>
      ) : isLoading ? (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-6">
            {[1, 2].map((key) => (
              <Skeleton key={key} className="h-28 w-full" />
            ))}
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      ) : cart.items.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Your cart is empty"
            text="Find a strap that fits your watch and it will appear here."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Button to="/find-my-strap" variant="accent">
                  Find my strap
                </Button>
                <Button to="/shop" variant="outline">
                  Shop all straps
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="min-w-0">
            <ul className="divide-y divide-line border-y border-line">
              {cart.items.map((line) => (
                <CartLine key={line.variantId} line={line} />
              ))}
            </ul>
            {cart.gift ? (
              <div className="border-b border-line py-5">
                <GiftLine gift={cart.gift} />
              </div>
            ) : null}
          </div>
          <Summary summary={cart.summary} />
        </div>
      )}
    </div>
  )
}
