import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import Icon from '../../components/common/Icon'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import { useCart } from '../../context/CartContext'
import { useToast } from '../../context/ToastContext'
import { useBundle, useBundles } from '../../hooks/useBundles'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPrice } from '../../utils/format'
import { colorOf, colorOptions, initialVariant, isAvailable, pickVariant, sizeOf, sizeOptions } from '../../utils/variants'
import NotFoundPage from './NotFoundPage'

/** The set's cover, or its straps' photos side by side. */
function SetImages({ bundle, className = '' }) {
  if (bundle.image) return <img src={bundle.image} alt="" className={`size-full object-cover ${className}`} />
  return (
    <div className={`grid size-full grid-cols-2 gap-1 ${className}`}>
      {bundle.products.slice(0, 4).map((product) =>
        product.image ? (
          <img key={product._id} src={product.image} alt="" className="size-full object-cover" />
        ) : (
          <span key={product._id} className="bg-sand" />
        ),
      )}
    </div>
  )
}

function SetCard({ bundle }) {
  return (
    <Link to={`/sets/${bundle.slug}`} className="group block overflow-hidden rounded-card border border-line bg-surface transition hover:border-ink/40">
      <div className="aspect-[4/3] overflow-hidden bg-sand">
        <SetImages bundle={bundle} className="transition duration-300 group-hover:scale-[1.02]" />
      </div>
      <div className="p-5">
        <h2 className="text-xl">{bundle.name}</h2>
        <p className="mt-1 text-sm text-ink-soft">{bundle.products.map((product) => product.name).join(' + ')}</p>
        {bundle.description ? <p className="mt-2 line-clamp-2 text-sm text-muted">{bundle.description}</p> : null}
        <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-lg font-semibold">{formatPrice(bundle.price)}</span>
          {bundle.separately > bundle.price ? (
            <>
              <span className="text-sm text-muted line-through">{formatPrice(bundle.separately)}</span>
              <span className="text-sm font-medium text-sale">Save {formatPrice(bundle.saving)}</span>
            </>
          ) : null}
        </p>
        <p className="mt-1 text-xs text-muted">For {bundle.products.length} straps, in the sizes and colours you pick</p>
      </div>
    </Link>
  )
}

export function BundlesPage() {
  useDocumentTitle('Strap sets')
  const { data: bundles, isLoading, isError, error, refetch } = useBundles()

  return (
    <div className="container-page py-10">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-cognac">Strap sets</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">Two straps, one better price</h1>
        <p className="mt-3 text-ink-soft">
          Each set pairs straps that work well together. Pick the size and colour of every strap; the set price comes off in the cart.
        </p>
      </header>

      <div className="mt-8">
        {isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((key) => (
              <Skeleton key={key} className="aspect-[4/5] w-full rounded-card" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : bundles.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {bundles.map((bundle) => (
              <SetCard key={bundle._id} bundle={bundle} />
            ))}
          </div>
        ) : (
          <EmptyState title="No sets right now" text="New sets arrive from time to time. Meanwhile, every strap is in the shop." action={<Button to="/shop">Shop all straps</Button>} />
        )}
      </div>
    </div>
  )
}

/** Colour and size of one strap in the set. */
function StrapPicker({ product, variant, onPick }) {
  const variants = product.variants
  const colors = colorOptions(variants)
  const sizes = sizeOptions(variants)
  const select = (changes, changed) => {
    const next = pickVariant(variants, { colorId: colorOf(variant)?._id, size: sizeOf(variant), ...changes }, changed)
    if (next) onPick(next)
  }
  const image = variant?.images?.[0] || product.image

  return (
    <li className="flex gap-4 rounded-card border border-line bg-surface p-4">
      <Link to={`/products/${product.slug}${variant ? `?variant=${variant._id}` : ''}`} className="size-24 shrink-0 overflow-hidden rounded-lg bg-sand sm:size-28">
        {image ? <img src={image} alt={product.name} className="size-full object-cover" /> : null}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="font-sans text-base font-semibold">
            <Link to={`/products/${product.slug}`} className="hover:underline">
              {product.name}
            </Link>
          </h2>
          {variant ? <span className="text-sm text-ink-soft">{formatPrice(variant.price)}</span> : null}
        </div>

        {colors.length > 0 ? (
          <fieldset className="mt-3">
            <legend className="text-xs text-muted">
              Colour: <span className="text-ink-soft">{colorOf(variant)?.name}</span>
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {colors.map((color) => {
                const active = colorOf(variant)?._id === color._id
                return (
                  <button
                    key={color._id}
                    type="button"
                    onClick={() => select({ colorId: color._id }, 'color')}
                    aria-pressed={active}
                    aria-label={`${product.name}: ${color.name}`}
                    title={color.name}
                    className={`size-8 rounded-full border-2 p-0.5 transition ${active ? 'border-ink' : 'border-transparent hover:border-line'}`}
                  >
                    <span className="block size-full rounded-full border border-ink/10" style={{ backgroundColor: color.hexCode }} />
                  </button>
                )
              })}
            </div>
          </fieldset>
        ) : null}

        {sizes.length > 0 ? (
          <fieldset className="mt-3">
            <legend className="text-xs text-muted">{variant?.optionLabel ? 'Size' : 'Lug width'}</legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {sizes.map((size) => {
                const active = sizeOf(variant) === size
                const available = isAvailable(variants, colorOf(variant)?._id, size)
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => select({ size }, 'size')}
                    aria-pressed={active}
                    aria-label={`${product.name}: ${size}`}
                    className={`rounded-full border px-3 py-1 text-sm transition ${
                      active ? 'border-ink bg-ink text-paper' : available ? 'border-line hover:border-ink' : 'border-dashed border-line text-muted'
                    }`}
                  >
                    {size}
                  </button>
                )
              })}
            </div>
          </fieldset>
        ) : null}

        {variant && variant.stock <= 0 ? (
          <p className="mt-2 text-sm text-sale">This colour and size is sold out. Pick another.</p>
        ) : variant && variant.stock <= 5 ? (
          <p className="mt-2 text-xs text-muted">Only {variant.stock} left</p>
        ) : null}
      </div>
    </li>
  )
}

/** Sizes every strap in the set comes in, for "one size for all". */
const sharedSizes = (products) => {
  const [first, ...rest] = products.map((product) => sizeOptions(product.variants))
  return (first || []).filter((size) => rest.every((sizes) => sizes.includes(size)))
}

function SetDetail({ bundle }) {
  useDocumentTitle(bundle.name)
  const { addItems } = useCart()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [picks, setPicks] = useState(() => Object.fromEntries(bundle.products.map((product) => [product._id, initialVariant(product.variants)])))

  const chosen = bundle.products.map((product) => picks[product._id])
  const separately = chosen.reduce((sum, variant) => sum + (variant?.price ?? 0), 0)
  const pay = Math.min(separately, bundle.price)
  const soldOut = bundle.products.filter((product) => !picks[product._id] || picks[product._id].stock <= 0)
  const common = sharedSizes(bundle.products)
  const commonSize = chosen.every((variant) => variant && sizeOf(variant) === sizeOf(chosen[0])) ? sizeOf(chosen[0]) : null

  const pickSizeForAll = (size) =>
    setPicks((current) =>
      Object.fromEntries(
        bundle.products.map((product) => {
          const now = current[product._id]
          const same = pickVariant(product.variants, { colorId: colorOf(now)?._id, size }, 'size')
          // Keep the colour when it is in stock in that size; otherwise another colour that is.
          const inStock = same?.stock > 0 ? same : product.variants.find((variant) => sizeOf(variant) === size && variant.stock > 0)
          return [product._id, inStock || same || now]
        }),
      ),
    )

  const add = async () => {
    setAdding(true)
    try {
      await addItems(chosen.map((variant) => ({ variantId: variant._id, quantity: 1 })))
      toast.show(`${bundle.name} added to cart`, { action: { label: 'View cart', to: '/cart' } })
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="container-page py-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link to="/" className="hover:text-ink">Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/sets" className="hover:text-ink">Strap sets</Link>
          </li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div>
          <div className="aspect-square overflow-hidden rounded-card bg-sand">
            <SetImages bundle={bundle} />
          </div>
        </div>

        <div className="min-w-0">
          <Badge tone="sale">Set of {bundle.products.length}</Badge>
          <h1 className="mt-3 text-3xl sm:text-4xl">{bundle.name}</h1>
          {bundle.description ? <p className="mt-3 text-ink-soft">{bundle.description}</p> : null}

          {common.length > 1 && !chosen.some((variant) => variant?.optionLabel) ? (
            <fieldset className="mt-6">
              <legend className="text-sm font-medium">One lug width for every strap</legend>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {common.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => pickSizeForAll(size)}
                    aria-pressed={commonSize === size}
                    className={`rounded-full border px-4 py-2 text-sm transition ${commonSize === size ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'}`}
                  >
                    {size}
                  </button>
                ))}
                <Link to="/lug-width-guide" className="ml-1 text-sm text-ink-soft underline-offset-4 hover:underline">
                  Not sure? Lug width guide
                </Link>
              </div>
            </fieldset>
          ) : null}

          <ul className="mt-6 space-y-3" aria-label="Straps in this set">
            {bundle.products.map((product) => (
              <StrapPicker
                key={product._id}
                product={product}
                variant={picks[product._id]}
                onPick={(variant) => setPicks((current) => ({ ...current, [product._id]: variant }))}
              />
            ))}
          </ul>

          <div className="mt-6 rounded-card bg-sand/60 p-5" aria-live="polite">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Bought separately</dt>
                <dd className={pay < separately ? 'text-muted line-through' : ''}>{formatPrice(separately)}</dd>
              </div>
              <div className="flex justify-between gap-4 text-base font-semibold">
                <dt>Set price</dt>
                <dd>{formatPrice(pay)}</dd>
              </div>
              {separately > pay ? (
                <div className="flex justify-between gap-4 font-medium text-sale">
                  <dt>You save</dt>
                  <dd>{formatPrice(separately - pay)}</dd>
                </div>
              ) : null}
            </dl>
            <Button size="lg" className="mt-4 w-full" onClick={add} loading={adding} disabled={soldOut.length > 0}>
              <Icon name="bag" className="size-4" />
              Add the set to cart
            </Button>
            {soldOut.length ? (
              <p className="mt-2 text-sm text-sale">{soldOut.map((product) => product.name).join(' and ')}: pick a size and colour in stock.</p>
            ) : null}
            <p className="mt-3 text-xs text-muted">
              The set price comes off in the cart while all its straps are there. It does not add to other offers: the bigger saving applies.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export function BundlePage() {
  const { slug } = useParams()
  const { data: bundle, isLoading, isError, error, refetch } = useBundle(slug)

  if (isLoading) {
    return (
      <div className="container-page grid gap-10 py-10 lg:grid-cols-2">
        <Skeleton className="aspect-square w-full rounded-card" />
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    )
  }
  if (isError && error.status === 404) return <NotFoundPage title="Set not found" />
  if (isError) {
    return (
      <div className="container-page py-16">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    )
  }
  return <SetDetail key={bundle._id} bundle={bundle} />
}

/** "Save with a set" on a product page: the live sets that include this strap. */
export function ProductSets({ product }) {
  const { data: bundles = [] } = useBundles(product._id)
  if (!bundles.length) return null

  return (
    <section className="mt-4 rounded-lg border border-line p-3" aria-label="Save with a set">
      <p className="text-sm font-medium">Save with a set</p>
      <ul className="mt-2 space-y-2">
        {bundles.map((bundle) => {
          const others = bundle.products.filter((item) => item._id !== product._id).map((item) => item.name)
          return (
            <li key={bundle._id}>
              <Link to={`/sets/${bundle.slug}`} className="group flex items-start gap-2.5 text-sm">
                <Icon name="layers" className="mt-0.5 size-4 shrink-0 text-cognac" />
                <span>
                  <span className="font-medium group-hover:underline">{bundle.name}</span>
                  <span className="block text-xs text-ink-soft">
                    With {others.join(' and ')}: {bundle.products.length === 2 ? 'both' : `all ${bundle.products.length}`} for {formatPrice(bundle.price)}
                    {bundle.saving ? `, save ${formatPrice(bundle.saving)}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
