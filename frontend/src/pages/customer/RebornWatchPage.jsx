import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import Icon from '../../components/common/Icon'
import QuantityStepper from '../../components/common/QuantityStepper'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import BackInStock from '../../components/product/BackInStock'
import OffersAvailable from '../../components/product/OffersAvailable'
import ProductCard from '../../components/product/ProductCard'
import ProductReviews from '../../components/product/ProductReviews'
import RatingStars from '../../components/product/RatingStars'
import Carousel from '../../components/reborn/Carousel'
import DeliveryCheck from '../../components/reborn/DeliveryCheck'
import WatchCard, { WatchCompareToggle } from '../../components/reborn/WatchCard'
import WatchGallery from '../../components/reborn/WatchGallery'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useToast } from '../../context/ToastContext'
import { useRebornWatch } from '../../hooks/useReborn'
import { useSeo } from '../../hooks/useSeo'
import { useSettings } from '../../hooks/useSettings'
import { useWishlist } from '../../hooks/useWishlist'
import { formatPrice } from '../../utils/format'
import { cannotPayReason } from '../../utils/payment'
import * as W from '../../utils/watches'
import NotFoundPage from './NotFoundPage'

/** The watch page (M11 Part 3): /reborn/watch/:slug, new or vintage. */

const MAX_PER_ITEM = 10
const hexOf = (value) => W.DIAL_COLOURS.find((colour) => colour.value === value)?.hex

const discountOf = (variant) => (variant.compareAtPrice > variant.price ? Math.floor(((variant.compareAtPrice - variant.price) / variant.compareAtPrice) * 100) : 0)

/** The selected dial colour: the one in the address, else the cheapest in stock, else the first. */
const pickVariant = (variants, id) =>
  variants.find((variant) => variant._id === id) ||
  [...variants].filter((variant) => variant.stock > 0).sort((a, b) => a.price - b.price)[0] ||
  variants[0]

/** What search engines read: Product with brand, model number, condition and offers. */
const watchSeo = (watch) => {
  const prices = watch.variants.map((variant) => variant.price)
  const available = !watch.sold && watch.variants.some((variant) => variant.stock > 0)
  const description = watch.shortDescription || watch.description
  // The watch's photos, else its dial colours' (an admin may keep them there only).
  const photos = watch.images?.length ? watch.images : watch.variants.flatMap((variant) => variant.images || [])
  return {
    title: watch.name,
    description,
    image: photos[0],
    type: 'product',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: watch.name,
      description,
      image: photos.slice(0, 4),
      brand: { '@type': 'Brand', name: watch.maker?.name },
      ...(watch.watch.referenceNumber ? { mpn: watch.watch.referenceNumber, model: watch.watch.referenceNumber } : {}),
      ...(watch.variants.length === 1 ? { sku: watch.variants[0].sku } : {}),
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'INR',
        lowPrice: (Math.min(...prices) / 100).toFixed(2),
        highPrice: (Math.max(...prices) / 100).toFixed(2),
        offerCount: prices.length,
        itemCondition: watch.condition === 'vintage' ? 'https://schema.org/UsedCondition' : 'https://schema.org/NewCondition',
        availability: watch.sold ? 'https://schema.org/SoldOut' : available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
      ...(watch.ratingCount > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: watch.ratingAvg.toFixed(1), reviewCount: watch.ratingCount } } : {}),
    },
  }
}

function Availability({ watch, variant }) {
  if (watch.sold) return <p className="text-sm font-medium text-sale">Sold{watch.soldAt ? ` on ${W.shortDay(watch.soldAt.slice(0, 10))}` : ''}</p>
  if (watch.reserved) {
    return (
      <p className="rounded-lg bg-cognac-soft px-4 py-3 text-sm text-cognac-dark">
        <strong className="font-semibold">Reserved.</strong> Another shopper is checking out with this one-of-a-kind piece. If they do not buy it, it comes back within a few minutes.
      </p>
    )
  }
  if (variant.stock <= 0) return <p className="text-sm font-medium text-sale">Out of stock</p>
  if (watch.condition === 'vintage') return <p className="text-sm font-medium text-success">One piece, available now</p>
  if (variant.stock <= 2) return <p className="text-sm font-medium text-cognac">Only {variant.stock} left</p>
  return <p className="text-sm font-medium text-success">In stock, ready to ship</p>
}

/** Quantity (new watches), Add to cart, Buy now, wishlist and compare. */
function WatchPurchase({ watch, variant }) {
  const { addItem } = useCart()
  const { isAuthenticated } = useAuth()
  const wishlist = useWishlist()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(null) // 'add' | 'buy'

  // A vintage piece held by another shopper at checkout cannot be bought meanwhile (M11 Part 4).
  const soldOut = watch.sold || watch.reserved || variant.stock <= 0
  const vintage = watch.condition === 'vintage'
  const max = Math.max(1, Math.min(variant.stock, MAX_PER_ITEM))
  const saved = wishlist.isSaved(watch._id)
  // Above the cash on delivery limit while online payment is off: say so here, not at checkout.
  const settings = useSettings()
  const payProblem = soldOut ? null : cannotPayReason(settings, variant.price)

  const add = async (thenCheckout) => {
    setBusy(thenCheckout ? 'buy' : 'add')
    try {
      await addItem(variant._id, vintage ? 1 : quantity)
      if (thenCheckout) {
        navigate('/checkout')
        return
      }
      toast.show(`${watch.name} added to cart`, { action: { label: 'View cart', to: '/cart' } })
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const toggleWishlist = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } })
      return
    }
    try {
      await wishlist.toggle(watch._id)
      toast.show(saved ? 'Removed from wishlist' : 'Saved to wishlist', { action: saved ? undefined : { label: 'View', to: '/account/wishlist' } })
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  return (
    <div className="space-y-3">
      {payProblem ? (
        <p className="rounded-lg bg-sand px-4 py-3 text-sm text-ink-soft">
          {payProblem}{' '}
          <Link to="/contact" className="font-medium text-ink underline underline-offset-2">
            Contact us to buy this watch
          </Link>
        </p>
      ) : null}
      {soldOut || payProblem ? null : (
        <div className="flex flex-wrap items-center gap-3">
          {vintage ? null : <QuantityStepper value={quantity} max={max} onChange={setQuantity} />}
          <Button size="lg" variant="outline" className="min-w-36 flex-1" onClick={() => add(false)} loading={busy === 'add'} disabled={Boolean(busy)}>
            <Icon name="bag" className="size-4" />
            Add to cart
          </Button>
          <Button size="lg" className="min-w-36 flex-1" onClick={() => add(true)} loading={busy === 'buy'} disabled={Boolean(busy)}>
            Buy now
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {watch.sold ? null : (
        <button type="button" onClick={toggleWishlist} disabled={wishlist.isToggling} aria-pressed={saved} className="inline-flex items-center gap-2 text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline">
          <Icon name="heart" filled={saved} className="size-4" />
          {saved ? 'Saved to wishlist' : 'Save to wishlist'}
        </button>
        )}
        <WatchCompareToggle watch={watch} />
      </div>
      {!watch.sold && variant.stock <= 0 && !vintage ? <BackInStock variantId={variant._id} /> : null}
      {watch.sold ? (
        <p className="rounded-lg bg-sand px-4 py-3 text-sm text-ink-soft">
          This piece has found a new home.{' '}
          <Link to="/reborn/vintage" className="font-medium text-ink underline underline-offset-2">
            See the vintage watches on sale
          </Link>
        </p>
      ) : null}
    </div>
  )
}

/** Specification rows; empty ones are left out. */
const specRows = (watch, variant) => {
  const spec = watch.watch
  return [
    ['Brand', watch.maker?.name],
    ['Reference', spec.referenceNumber],
    ['Collection', spec.collectionName],
    ['For', W.labelOf(W.WATCH_GENDERS, spec.gender)],
    ['Movement', W.labelOf(W.WATCH_MOVEMENTS, spec.movement)],
    ['Display', spec.displayType ? W.labelOf(W.WATCH_DISPLAY_TYPES, spec.displayType) : null],
    ['Functions', spec.functions?.length ? spec.functions.map((value) => W.labelOf(W.WATCH_FUNCTIONS, value)).join(', ') : null],
    ['Dial colour', variant?.dialColour ? W.labelOf(W.DIAL_COLOURS, variant.dialColour) : null],
    ['Dial shape', spec.dialShape ? W.labelOf(W.WATCH_DIAL_SHAPES, spec.dialShape) : null],
    ['Case size', `${spec.caseSizeMm} mm`],
    ['Case thickness', spec.caseThicknessMm ? `${spec.caseThicknessMm} mm` : null],
    ['Case', spec.caseMaterial ? W.labelOf(W.WATCH_CASE_MATERIALS, spec.caseMaterial) : null],
    ['Glass', spec.glass ? W.labelOf(W.WATCH_GLASS, spec.glass) : null],
    ['Strap', [W.labelOf(W.WATCH_STRAP_MATERIALS, spec.strapMaterial), spec.strapColour].filter(Boolean).join(', ')],
    ['Lug width', spec.lugWidthId?.label],
    ['Water resistance', spec.waterResistanceM ? `${spec.waterResistanceM} m` : null],
    ['Warranty', spec.warrantyMonths ? `${spec.warrantyMonths} months` : null],
  ].filter(([, value]) => value)
}

/** "More information": who made or imported it, where, and what is in the box (Legal Metrology). */
const moreInfoRows = (watch, variant) =>
  [
    ['Manufacturer / importer', watch.watch.manufacturer],
    ['Country of origin', watch.watch.countryOfOrigin],
    ['Net quantity', '1 watch'],
    ['SKU', variant?.sku],
  ].filter(([, value]) => value)

/** Specifications in two columns: the name small and dark, the value under it. */
function SpecGrid({ rows }) {
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="font-medium text-ink">{label}</dt>
          <dd className="mt-0.5 break-words text-ink-soft">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * One fold of the watch details: a header button that opens and closes
 * its panel (a labelled region). Several can be open at once.
 */
function DetailsFold({ id, title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-line">
      <h2 className="font-sans text-base font-semibold">
        <button
          type="button"
          id={`${id}-button`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-4 py-4 text-left hover:text-forest"
        >
          {title}
          <Icon name={open ? 'chevronUp' : 'chevronDown'} className="size-5 shrink-0 text-ink-soft" />
        </button>
      </h2>
      <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-button`} hidden={!open} className="pb-5">
        {children}
      </div>
    </div>
  )
}

function SpecList({ rows }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[9rem_1fr] gap-4 py-2.5">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Vintage: grade with its fixed meaning, the written report, flaw photos and the facts that matter. */
function ConditionReport({ watch }) {
  const vintage = watch.watch.vintage || {}
  const grade = W.VINTAGE_GRADES.find((item) => item.value === vintage.grade)
  const rows = [
    ['Year', vintage.year || vintage.decade],
    ['Box and papers', vintage.boxAndPapers ? W.labelOf(W.BOX_AND_PAPERS, vintage.boxAndPapers) : null],
    ['Accuracy', vintage.accuracy],
    ['Service history', vintage.serviceHistory],
    ['Original parts', vintage.originalParts],
    ['Checked by', vintage.authenticatedBy],
    ['Certificate', vintage.certificateNumber],
  ].filter(([, value]) => value)

  return (
    <>
      {grade ? (
        <div className="rounded-card bg-sand p-4">
          <p className="text-sm">
            Grade: <strong className="font-semibold">{grade.label}</strong>
          </p>
          <p className="mt-1 text-sm text-ink-soft">{grade.meaning}</p>
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Our grades">
            {W.VINTAGE_GRADES.map((item) => (
              <li key={item.value} className={`rounded-full px-2.5 py-1 text-xs ${item.value === grade.value ? 'bg-ink text-paper' : 'bg-surface text-ink-soft'}`} title={item.meaning}>
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {vintage.conditionReport ? <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{vintage.conditionReport}</p> : null}
      {rows.length ? (
        <div className="mt-3">
          <SpecList rows={rows} />
        </div>
      ) : null}
      {vintage.flawPhotos?.length ? (
        <div className="mt-4">
          <h3 className="font-sans text-sm font-semibold">Every mark, photographed</h3>
          <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {vintage.flawPhotos.map((photo) => (
              <li key={photo.url}>
                <figure>
                  <img src={photo.url} alt={photo.caption || 'Close-up of a mark'} className="aspect-square w-full rounded-lg bg-sand object-cover" loading="lazy" />
                  {photo.caption ? <figcaption className="mt-1 text-xs text-muted">{photo.caption}</figcaption> : null}
                </figure>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}

/** "Straps that fit this watch": the link between the two shops. */
function FittingStraps({ watch }) {
  const straps = watch.straps
  if (!straps?.items?.length) return null
  const how = straps.lugWidth ? `${straps.lugWidth.label} lug width, standard spring bars` : `made for the ${watch.name}`

  return (
    <div className="mt-16">
      <Carousel
        eyebrow="Change its look"
        title="Straps that fit this watch"
        label="Straps that fit this watch"
        action={
          <Link to={straps.link} className="hidden text-sm font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline sm:inline">
            See all {straps.total}
          </Link>
        }
      >
        {straps.items.map((strap) => (
          <ProductCard key={strap._id} product={strap} />
        ))}
      </Carousel>
      <p className="text-sm text-muted">
        All {how}.{' '}
        <Link to={straps.link} className="font-medium text-ink underline underline-offset-2">
          See every strap that fits ({straps.total})
        </Link>
      </p>
    </div>
  )
}

/** The page's shape while it loads (breadcrumb, photo with thumbnails, details), so nothing jumps. */
function WatchSkeleton() {
  return (
    <div className="container-page min-h-screen py-8">
      <Skeleton className="mb-6 h-5 w-64 max-w-full" />
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col-reverse gap-3 lg:flex-row">
          <div className="grid grid-cols-5 gap-2 lg:flex lg:w-20 lg:flex-col">
            {Array.from({ length: 2 }, (_, index) => (
              <Skeleton key={index} className="aspect-square w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="aspect-square w-full flex-1 rounded-card" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </div>
  )
}

function WatchDetail({ watch }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const variant = pickVariant(watch.variants, searchParams.get('variant'))
  useSeo(watchSeo(watch))

  // A thumbnail that belongs to another dial colour selects that colour, and the gallery opens on it.
  const [shownImage, setShownImage] = useState(null)
  const vintage = watch.condition === 'vintage'
  const images = [...new Set([...(variant?.images || []), ...watch.images])]
  const otherDialOf = (image) =>
    (variant?.images || []).includes(image)
      ? null
      : watch.variants.find((item) => item._id !== variant?._id && (item.images || []).includes(image)) || null
  const pickImage = (image) => {
    const other = otherDialOf(image)
    if (!other) return false
    setShownImage(image)
    setSearchParams({ variant: other._id }, { replace: true })
    return true
  }
  const pickDial = (item) => {
    setShownImage(null)
    setSearchParams({ variant: item._id }, { replace: true })
  }
  const listing = vintage ? ['Vintage', '/reborn/vintage'] : ['New watches', '/reborn/new']
  const discount = discountOf(variant)
  const prices = new Set(watch.variants.map((item) => item.price))
  const badge = watch.sold ? null : watch.boughtThisWeek ? 'Trending' : null

  return (
    <div className="container-page py-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          {[
            ['Watch Reborn', '/reborn'],
            listing,
            [watch.maker.name, `/reborn/brand/${watch.maker.slug}`],
          ].map(([label, to]) => (
            <li key={to} className="flex items-center gap-1.5">
              <Link to={to} className="hover:text-ink hover:underline">
                {label}
              </Link>
              <Icon name="chevronRight" className="size-3.5" />
            </li>
          ))}
          <li aria-current="page" className="text-ink-soft">
            {watch.name}
          </li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        {/* On wide screens the photos stay in view while the specs scroll (below the sticky header);
            the width is capped by the screen height so the whole photo fits. */}
        <div className="lg:sticky lg:top-64 lg:w-full lg:max-w-[calc(100vh-12rem)] lg:self-start">
          <WatchGallery
            key={variant?._id}
            images={images}
            name={watch.name}
            initialImage={shownImage}
            onPick={pickImage}
            labelFor={(image) => {
              const other = otherDialOf(image)
              return other ? `Show the ${W.labelOf(W.DIAL_COLOURS, other.dialColour) || 'other'} dial` : null
            }}
          />
        </div>

        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            {badge ? <Badge tone="info">{badge}</Badge> : null}
            {watch.sold ? <Badge tone="muted">Sold</Badge> : null}
            <Link to={`/reborn/brand/${watch.maker.slug}`} className="font-medium text-ink-soft hover:text-ink hover:underline">
              {watch.maker.name}
            </Link>
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl">{watch.name}</h1>
          <p className="mt-2 text-sm text-muted">
            {[
              watch.watch.referenceNumber ? `Ref. ${watch.watch.referenceNumber}` : null,
              vintage ? ['Vintage', watch.watch.vintage?.year || watch.watch.vintage?.decade].filter(Boolean).join(', ') : W.genderLabel(watch.watch.gender),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {watch.ratingCount > 0 ? (
            <a href="#reviews" className="mt-2 inline-block hover:underline" aria-label={`Rated ${watch.ratingAvg.toFixed(1)} out of 5 from ${watch.ratingCount} reviews. Read the reviews`}>
              <RatingStars value={watch.ratingAvg} count={watch.ratingCount} className="text-sm" />
            </a>
          ) : null}

          <div className="mt-5">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className={`text-2xl font-semibold ${watch.sold ? 'text-muted line-through' : ''}`}>{formatPrice(variant.price)}</span>
              {variant.compareAtPrice > variant.price && !watch.sold ? (
                <>
                  <span className="text-base text-muted">
                    MRP <s>{formatPrice(variant.compareAtPrice)}</s>
                  </span>
                  <span className="text-sm font-semibold text-sale">{discount}% off</span>
                </>
              ) : null}
            </p>
            <p className="mt-1 text-xs text-muted">Inclusive of all taxes{prices.size > 1 ? ' · price depends on the dial colour' : ''}</p>
            {watch.boughtThisWeek ? <p className="mt-2 text-sm text-ink-soft">{watch.boughtThisWeek} bought in the last 7 days</p> : null}
          </div>

          {watch.shortDescription ? <p className="mt-5 text-ink-soft">{watch.shortDescription}</p> : null}

          {watch.variants.length > 1 ? (
            <div className="mt-6">
              <p className="text-sm font-medium">
                Dial colour: <span className="font-normal text-ink-soft">{W.labelOf(W.DIAL_COLOURS, variant.dialColour)}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {watch.variants.map((item) => {
                  const active = item._id === variant._id
                  const label = `${W.labelOf(W.DIAL_COLOURS, item.dialColour) || item.sku}${item.stock > 0 ? '' : ', out of stock'}`
                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => pickDial(item)}
                      aria-pressed={active}
                      aria-label={label}
                      title={label}
                      className={`relative size-10 rounded-full border-2 p-0.5 transition ${active ? 'border-ink' : 'border-transparent hover:border-line'}`}
                    >
                      <span className="block size-full rounded-full border border-ink/10 dark:border-ink/40" style={{ backgroundColor: hexOf(item.dialColour) || '#ccc' }} />
                      {item.stock > 0 ? null : <span className="absolute inset-0 m-auto h-0.5 w-8 -rotate-45 rounded bg-ink/60" aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-6 space-y-4">
            <Availability watch={watch} variant={variant} />
            <WatchPurchase key={variant._id} watch={watch} variant={variant} />
          </div>

          {watch.sold ? null : (
          <ul className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
            {vintage ? (
              <>
                <li className="flex items-start gap-2">
                  <Icon name="shield" className="mt-0.5 size-4 shrink-0 text-forest" />
                  Checked by our watchmaker{watch.watch.warrantyMonths ? `, ${watch.watch.warrantyMonths}-month warranty on the movement` : ''}
                </li>
                <li className="flex items-start gap-2">
                  <Icon name="eye" className="mt-0.5 size-4 shrink-0 text-forest" />
                  Graded honestly, every flaw shown
                </li>
              </>
            ) : (
              <>
                <li className="flex items-start gap-2">
                  <Icon name="shield" className="mt-0.5 size-4 shrink-0 text-forest" />
                  {watch.maker.isAuthorised ? 'Authorised dealer' : 'Genuine product'}
                  {watch.watch.warrantyMonths ? ` · Official brand warranty, ${watch.watch.warrantyMonths} months` : ''}
                </li>
                <li className="flex items-start gap-2">
                  <Icon name="box" className="mt-0.5 size-4 shrink-0 text-forest" />
                  Brand box and warranty card
                </li>
              </>
            )}
          </ul>
          )}

          {watch.sold ? null : <OffersAvailable product={{ _id: watch._id, kind: 'watch' }} className="mt-6" />}

          {watch.sold ? null : (
            <div className="mt-6">
              <DeliveryCheck />
            </div>
          )}

          <div className="mt-10 border-t border-line">
            <DetailsFold id="watch-description" title="Product description" defaultOpen>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{watch.description}</p>
            </DetailsFold>
            {vintage ? (
              <DetailsFold id="watch-condition" title="Condition report" defaultOpen>
                <ConditionReport watch={watch} />
              </DetailsFold>
            ) : null}
            <DetailsFold id="watch-specs" title="Specifications">
              <SpecGrid rows={specRows(watch, variant)} />
            </DetailsFold>
            <DetailsFold id="watch-more" title="More information">
              <SpecGrid rows={moreInfoRows(watch, variant)} />
            </DetailsFold>
          </div>
        </div>
      </div>

      <FittingStraps watch={watch} />

      {vintage ? null : <ProductReviews productId={watch._id} noun="watch" />}

      {watch.alsoBought?.watches?.length || watch.alsoBought?.straps?.length ? (
        <div className="mt-16">
          <Carousel eyebrow="From real orders" title="Customers also bought" label="Customers also bought">
            {[
              ...watch.alsoBought.watches.map((item) => <WatchCard key={`w-${item._id}`} watch={item} />),
              ...watch.alsoBought.straps.map((item) => <ProductCard key={`s-${item._id}`} product={item} />),
            ]}
          </Carousel>
        </div>
      ) : null}

      {watch.recommended?.length ? (
        <div className="mt-16">
          <Carousel eyebrow="More like this" title="Recommended for you" label="Recommended for you">
            {watch.recommended.map((item) => (
              <WatchCard key={item._id} watch={item} />
            ))}
          </Carousel>
        </div>
      ) : null}
    </div>
  )
}

export default function RebornWatchPage() {
  const { slug } = useParams()
  const { data: watch, isLoading, isError, error, refetch } = useRebornWatch(slug)

  if (isLoading) return <WatchSkeleton />
  if (isError && error.status === 404) return <NotFoundPage title="Watch not found" />
  if (isError) {
    return (
      <div className="container-page py-16">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    )
  }
  return <WatchDetail key={watch._id} watch={watch} />
}
