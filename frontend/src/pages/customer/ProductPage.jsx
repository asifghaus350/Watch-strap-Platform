import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import Icon from '../../components/common/Icon'
import QuantityStepper from '../../components/common/QuantityStepper'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import FitsList from '../../components/product/FitsList'
import ProductSets from '../../components/product/ProductSets'
import StrapPreview from '../../components/product/StrapPreview'
import BackInStock from '../../components/product/BackInStock'
import { CompareToggle } from '../../components/product/ProductCard'
import RecentlyViewed from '../../components/product/RecentlyViewed'
import MyWatchFit from '../../components/watches/MyWatchFit'
import { rememberViewed } from '../../utils/recentlyViewed'
import ProductReviews from '../../components/product/ProductReviews'
import RatingStars from '../../components/product/RatingStars'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useToast } from '../../context/ToastContext'
import { useProduct } from '../../hooks/queries'
import { promotionsFor, useLivePromotions } from '../../hooks/usePromotions'
import { useWishlist } from '../../hooks/useWishlist'
import { useSeo } from '../../hooks/useSeo'
import { formatPrice } from '../../utils/format'
import { colorOf, colorOptions, initialVariant, isAvailable, pickVariant, sizeOf, sizeOptions } from '../../utils/variants'
import NotFoundPage from './NotFoundPage'
import { productPhoto, thumbnail } from '../../utils/images'

const variantPhotos = (product) => product.variants.flatMap((variant) => variant.images || [])

/**
 * Product photos, plus the strap drawn on a watch ("On a watch") when a variant is selected.
 * `onPick(image)` takes over a thumbnail click (a photo of another colour selects that colour)
 * and `initialImage` opens the gallery on that photo.
 */
function Gallery({ images, name, preview, onWatch = false, onWatchChange = () => {}, onPick, initialImage, labelFor }) {
  // The gallery restarts for each variant; "On a watch" stays open across colours and sizes.
  const [index, setIndexState] = useState(() =>
    images.includes(initialImage) ? images.indexOf(initialImage) : onWatch && preview ? images.length : 0
  )
  const setIndex = (next) => {
    setIndexState(next)
    onWatchChange(next === images.length)
  }
  const showPreview = Boolean(preview) && index === images.length
  const current = images[Math.min(index, images.length - 1)]
  const thumbs = images.length > 1 || preview

  return (
    <div>
      <div className="aspect-square overflow-hidden rounded-card bg-sand">
        {showPreview ? preview : current ? <img src={current} alt={name} className="size-full object-cover" /> : null}
      </div>
      {thumbs ? (
        <div className="mt-3 grid grid-cols-5 gap-2">
          {images.map((image, i) => (
            <button
              key={image}
              type="button"
              onClick={() => {
                if (!onPick?.(image)) setIndex(i)
              }}
              aria-label={labelFor?.(image) || `Show image ${i + 1}`}
              aria-current={i === index}
              className={`aspect-square overflow-hidden rounded-lg border-2 ${
                i === index ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'
              }`}
            >
              <img src={thumbnail(image)} alt="" className="size-full object-cover" />
            </button>
          ))}
          {preview ? (
            <button
              type="button"
              onClick={() => setIndex(images.length)}
              aria-label="See this strap on a watch"
              aria-current={showPreview}
              className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 bg-surface text-[11px] font-medium text-ink-soft ${
                showPreview ? 'border-ink' : 'border-line hover:border-ink/40'
              }`}
            >
              <Icon name="watch" className="size-6" />
              On a watch
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function StockStatus({ variant }) {
  if (variant.stock <= 0) return <p className="text-sm font-medium text-sale">Out of stock</p>
  if (variant.stock <= (variant.lowStockThreshold ?? 5)) {
    return <p className="text-sm font-medium text-cognac">Only {variant.stock} left</p>
  }
  return <p className="text-sm font-medium text-success">In stock, ready to ship</p>
}

function Specs({ variant, product }) {
  const rows = [
    ['Material', variant.materialId?.name],
    ['Colour', variant.colorId?.name],
    ['Lug width', variant.lugWidthId?.label],
    ['Fitting', variant.fitting === 'proprietary' ? 'Brand-specific connector' : 'Standard spring bars'],
    ['Strap length', variant.strapLength],
    [
      'Fits wrists',
      variant.wristSizeMin && variant.wristSizeMax ? `${variant.wristSizeMin}–${variant.wristSizeMax} mm` : null,
    ],
    ['Closure', variant.closureType],
    ['Thickness', variant.thickness ? `${variant.thickness} mm` : null],
    ['Warranty', product.warranty],
    ['SKU', variant.sku],
  ].filter(([, value]) => value)

  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[8rem_1fr] gap-4 py-2.5">
          <dt className="text-muted">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const MAX_PER_ITEM = 10

/** Quantity, add to cart and save to wishlist for the selected variant. */
function PurchaseBox({ variant, product }) {
  const { addItem } = useCart()
  const { isAuthenticated } = useAuth()
  const wishlist = useWishlist()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [quantity, setQuantity] = useState(1)
  const [adding, setAdding] = useState(false)

  const max = Math.max(1, Math.min(variant.stock, MAX_PER_ITEM))
  const soldOut = variant.stock <= 0
  const saved = wishlist.isSaved(product._id)

  const add = async () => {
    setAdding(true)
    try {
      await addItem(variant._id, quantity)
      toast.show(`${product.name} added to cart`, { action: { label: 'View cart', to: '/cart' } })
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setAdding(false)
    }
  }

  const toggleWishlist = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } })
      return
    }
    try {
      await wishlist.toggle(product._id)
      toast.show(saved ? 'Removed from wishlist' : 'Saved to wishlist', {
        action: saved ? undefined : { label: 'View', to: '/account/wishlist' },
      })
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {!soldOut ? <QuantityStepper value={quantity} max={max} onChange={setQuantity} /> : null}
        <Button size="lg" className="min-w-0 flex-1" onClick={add} loading={adding} disabled={soldOut}>
          <Icon name="bag" className="size-4" />
          {soldOut ? 'Out of stock' : 'Add to cart'}
        </Button>
        <button
          type="button"
          onClick={toggleWishlist}
          disabled={wishlist.isToggling}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`flex size-12 items-center justify-center rounded-full border transition ${
            saved ? 'border-cognac text-cognac' : 'border-line hover:border-ink'
          }`}
        >
          <Icon name="heart" filled={saved} />
        </button>
      </div>
      {soldOut ? <BackInStock variantId={variant._id} /> : null}
      <CompareToggle product={product} />
    </div>
  )
}

/** Offers that apply to this strap, under the price. */
function ProductOffers({ product }) {
  const { data: live = [] } = useLivePromotions()
  const offers = promotionsFor(product, live)
  if (!offers.length) return null

  return (
    <ul className="mt-4 space-y-2" aria-label="Offers">
      {offers.map((offer) => (
        <li key={offer._id} className="flex gap-2.5 rounded-lg bg-forest-soft/60 px-3 py-2.5 text-sm">
          <Icon name="tag" className="mt-0.5 size-4 shrink-0 text-forest" />
          <span>
            <span className="font-medium text-forest">{offer.title}</span>
            {offer.description ? <span className="block text-xs text-ink-soft">{offer.description}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ProductSkeleton() {
  return (
    <div className="container-page grid gap-10 py-10 lg:grid-cols-2">
      <Skeleton className="aspect-square w-full rounded-card" />
      <div className="space-y-4">
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  )
}

/** Search details for a product: its own words and photo, and its price range for Google. */
const productSeo = (product) => {
  const prices = product.variants.map((item) => item.price)
  const inStock = product.variants.some((item) => item.stock > 0)
  return {
    title: product.name,
    description: product.shortDescription || product.description,
    image: productPhoto(product),
    type: 'product',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description: product.shortDescription || product.description,
      image: (product.images?.length ? product.images : variantPhotos(product)).slice(0, 4),
      brand: { '@type': 'Brand', name: 'Watch Strap Co.' },
      ...(prices.length
        ? {
            offers: {
              '@type': 'AggregateOffer',
              priceCurrency: 'INR',
              lowPrice: (Math.min(...prices) / 100).toFixed(2),
              highPrice: (Math.max(...prices) / 100).toFixed(2),
              offerCount: prices.length,
              availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            },
          }
        : {}),
      ...(product.ratingCount > 0
        ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.ratingAvg.toFixed(1), reviewCount: product.ratingCount } }
        : {}),
    },
  }
}

function ProductDetail({ product }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const variants = product.variants
  const variant = initialVariant(variants, searchParams.get('variant'))
  const [onWatch, setOnWatch] = useState(false)

  useSeo(productSeo(product))
  useEffect(() => rememberViewed(product._id), [product._id])

  const select = (changes, changed) => {
    const next = pickVariant(
      variants,
      { colorId: colorOf(variant)?._id, size: sizeOf(variant), ...changes },
      changed
    )
    if (next) setSearchParams({ variant: next._id }, { replace: true })
  }

  const colors = colorOptions(variants)
  const sizes = sizeOptions(variants)
  // Without product photos, every colour's photos show (clicking one selects that colour).
  const images = [...new Set([...(variant?.images || []), ...(product.images?.length ? product.images : variantPhotos(product))])]
  // A photo of another colour selects that colour (keeping the size when it can), and the gallery opens on it.
  const [shownImage, setShownImage] = useState(null)
  const otherColourOf = (image) => {
    if ((variant?.images || []).includes(image)) return null
    const owner = variants.find((item) => (item.images || []).includes(image))
    return owner && colorOf(owner)?._id !== colorOf(variant)?._id ? colorOf(owner) : null
  }
  const pickImage = (image) => {
    const colour = otherColourOf(image)
    if (!colour) return false
    setShownImage(image)
    select({ colorId: colour._id }, 'color')
    return true
  }
  const strapType = product.categoryIds?.find((category) => category.type === 'strapType')

  return (
    <div className="container-page py-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link to="/" className="hover:text-ink">Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/shop" className="hover:text-ink">Shop</Link>
          </li>
          {strapType ? (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link to={`/shop?category=${strapType.slug}`} className="hover:text-ink">
                  {strapType.name}
                </Link>
              </li>
            </>
          ) : null}
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        {/* On wide screens the photos stay in view while the details scroll (below the sticky header);
            the width is capped by the screen height so the photo and its thumbnails both fit. */}
        <div className="lg:sticky lg:top-64 lg:w-full lg:max-w-[calc((100vh-19rem)/1.25)] lg:self-start">
          <Gallery
            key={variant?._id}
            images={images}
            name={product.name}
            preview={variant ? <StrapPreview product={product} variant={variant} /> : null}
            onWatch={onWatch}
            onWatchChange={setOnWatch}
            initialImage={shownImage}
            onPick={pickImage}
            labelFor={(image) => (otherColourOf(image) ? `Show the ${otherColourOf(image).name} strap` : null)}
          />
        </div>

        <div>
          <div className="flex flex-wrap gap-2">
            {variant?.compareAtPrice > variant?.price ? <Badge tone="sale">Sale</Badge> : null}
            {product.isNewArrival ? <Badge tone="new">New</Badge> : null}
          </div>

          <h1 className="mt-3 text-3xl sm:text-4xl">{product.name}</h1>
          {product.ratingCount > 0 ? (
            <a href="#reviews" className="mt-2 inline-block hover:underline" aria-label={`Rated ${product.ratingAvg.toFixed(1)} out of 5 from ${product.ratingCount} reviews. Read the reviews`}>
              <RatingStars value={product.ratingAvg} count={product.ratingCount} className="text-sm" />
            </a>
          ) : null}

          {variant ? (
            <>
              <p className="mt-5 flex items-baseline gap-3">
                <span className="text-2xl font-semibold">{formatPrice(variant.price)}</span>
                {variant.compareAtPrice > variant.price ? (
                  <>
                    <span className="text-base text-muted line-through">{formatPrice(variant.compareAtPrice)}</span>
                    <span className="text-sm font-medium text-sale">
                      Save {Math.round((1 - variant.price / variant.compareAtPrice) * 100)}%
                    </span>
                  </>
                ) : null}
              </p>
              <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>
            </>
          ) : null}

          <ProductOffers product={product} />
          <ProductSets product={product} />

          {product.shortDescription ? <p className="mt-5 text-ink-soft">{product.shortDescription}</p> : null}

          {colors.length > 0 ? (
            <div className="mt-6">
              <p className="text-sm font-medium">
                Colour: <span className="font-normal text-ink-soft">{colorOf(variant)?.name}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {colors.map((color) => {
                  const active = colorOf(variant)?._id === color._id
                  return (
                    <button
                      key={color._id}
                      type="button"
                      onClick={() => {
                        setShownImage(null)
                        select({ colorId: color._id }, 'color')
                      }}
                      aria-pressed={active}
                      aria-label={color.name}
                      title={color.name}
                      className={`size-10 rounded-full border-2 p-0.5 transition ${
                        active ? 'border-ink' : 'border-transparent hover:border-line'
                      }`}
                    >
                      <span className="block size-full rounded-full border border-ink/10 dark:border-ink/40" style={{ backgroundColor: color.hexCode }} />
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {sizes.length > 1 ? (
            <div className="mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-sm font-medium">{variant?.optionLabel ? 'Size' : 'Lug width'}</p>
                {variant?.optionLabel ? null : (
                  <Link to="/lug-width-guide" className="text-xs text-ink-soft underline underline-offset-4 hover:text-ink">
                    Which size? Lug width guide
                  </Link>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {sizes.map((size) => {
                  const active = sizeOf(variant) === size
                  const available = isAvailable(variants, colorOf(variant)?._id, size)
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => select({ size }, 'size')}
                      aria-pressed={active}
                      className={`rounded-full border px-4 py-2 text-sm transition ${
                        active
                          ? 'border-ink bg-ink text-paper'
                          : available
                            ? 'border-line hover:border-ink'
                            : 'border-dashed border-line text-muted'
                      }`}
                    >
                      {size}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {variant ? (
            <div className="mt-6 space-y-4">
              <StockStatus variant={variant} />
              <PurchaseBox key={variant._id} variant={variant} product={product} />
              <MyWatchFit variantId={variant._id} />
              <FitsList variantId={variant._id} />
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted">This strap is not available right now.</p>
          )}

          <div className="mt-10 space-y-8">
            <section>
              <h2 className="font-sans text-base font-semibold">Details</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{product.description}</p>
            </section>
            {variant ? (
              <section>
                <h2 className="font-sans text-base font-semibold">Specifications</h2>
                <div className="mt-2">
                  <Specs variant={variant} product={product} />
                </div>
              </section>
            ) : null}
            {product.careInstructions ? (
              <section>
                <h2 className="font-sans text-base font-semibold">Care</h2>
                <p className="mt-3 text-sm text-ink-soft">{product.careInstructions}</p>
              </section>
            ) : null}
          </div>
        </div>
      </div>

      <ProductReviews productId={product._id} />
      <RecentlyViewed excludeId={product._id} />
    </div>
  )
}

export default function ProductPage() {
  const { slug } = useParams()
  const { search } = useLocation()
  const { data: product, isLoading, isError, error, refetch } = useProduct(slug)

  if (isLoading) return <ProductSkeleton />
  if (isError && error.status === 404) return <NotFoundPage title="Strap not found" />
  // A watch has its own page in Watch Reborn (M11).
  if (product?.kind === 'watch') return <Navigate to={`/reborn/watch/${product.slug}${search}`} replace />
  if (isError) {
    return (
      <div className="container-page py-16">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    )
  }

  return <ProductDetail key={product._id} product={product} />
}
