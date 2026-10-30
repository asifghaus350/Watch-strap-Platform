import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { reviewApi } from '../../api/endpoints'

import Icon from '../../components/common/Icon'
import NewsletterForm from '../../components/common/NewsletterForm'
import { Button, ErrorState, SectionHeading } from '../../components/common/ui'
import HeroArt from '../../components/home/HeroArt'
import StrapTypeArt from '../../components/home/StrapTypeArt'
import { TrustBlocks } from '../../components/layout/Footer'
import { ProductGrid } from '../../components/product/ProductCard'
import RatingStars from '../../components/product/RatingStars'
import { useColors, useLugWidths, useProducts, useStrapTypes, useWatchBrands } from '../../hooks/queries'
import { useSeo } from '../../hooks/useSeo'
import { useSettings } from '../../hooks/useSettings'
import { thumbnail } from '../../utils/images'

/** Find My Strap, right under the hero: pick the watch brand, see the straps that fit. */
function FindStrapBand() {
  const navigate = useNavigate()
  const { data: brands = [] } = useWatchBrands()
  const [brand, setBrand] = useState('')

  const smart = brands.filter((b) => b.type === 'smart')
  const traditional = brands.filter((b) => b.type === 'traditional')

  return (
    <section aria-labelledby="find-strap-band" className="border-b border-line bg-surface">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          navigate(brand ? `/find-my-strap?brand=${brand}` : '/find-my-strap')
        }}
        className="container-page grid items-center gap-4 py-6 md:grid-cols-[auto_1fr_auto] md:gap-6"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-white">
            <Icon name="watch" className="size-5" />
          </span>
          <div>
            <h2 id="find-strap-band" className="font-sans text-base font-semibold">
              Find my strap
            </h2>
            <p className="text-sm text-muted">Pick your watch. We show only the straps that fit it.</p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="hero-brand" className="sr-only">
            Watch brand
          </label>
          <select
            id="hero-brand"
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
            className="h-12 w-full rounded-full border border-line bg-paper px-4 text-sm focus:border-ink focus:outline-none"
          >
            <option value="">Choose your watch brand…</option>
            {smart.length ? (
              <optgroup label="Smartwatches">
                {smart.map((b) => (
                  <option key={b._id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {traditional.length ? (
              <optgroup label="Watches">
                {traditional.map((b) => (
                  <option key={b._id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          <Button type="submit" variant="accent" size="lg" className="shrink-0">
            Show my straps
            <Icon name="arrowRight" className="size-4" />
          </Button>
        </div>

        <p className="text-sm text-muted md:text-right">
          Watch not listed?{' '}
          <Link to="/find-my-strap?by=width" className="font-medium text-ink underline underline-offset-2">
            Search by lug width
          </Link>
        </p>
      </form>
    </section>
  )
}

/**
 * The hero: words on the left, a picture on the right (the photo from
 * Store settings, else our own drawing), with Find My Strap right below.
 */
function Hero({ title, eyebrow, image }) {
  const { data: colors = [] } = useColors()

  return (
    <>
      <section className="relative overflow-hidden bg-sand">
        {/* A lighter panel behind the words, cut on a slant. */}
        <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[62%] bg-paper/55 [clip-path:polygon(0_0,100%_0,82%_100%,0_100%)] lg:block" aria-hidden="true" />

        <div className="container-page grid items-center gap-10 py-12 lg:min-h-[34rem] lg:grid-cols-2 lg:py-20">
          <div className="relative z-10">
            {eyebrow ? (
              <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-cognac">
                {eyebrow}
                <span className="h-px w-10 bg-cognac/60" aria-hidden="true" />
              </p>
            ) : null}
            <h1 className="mt-4 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{title}</h1>
            <p className="mt-5 max-w-xl text-base text-ink-soft sm:text-lg">
              Leather, suede, sailcloth, rubber and nylon straps from 16 to 24mm, plus bands for Apple Watch, Pixel
              Watch and Garmin.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/shop"
                className="inline-flex h-13 items-center gap-2 rounded-full bg-brand px-7 text-base font-medium text-white shadow-lg shadow-brand/20 transition hover:bg-brand/90"
              >
                Shop all straps
                <Icon name="arrowRight" className="size-4" />
              </Link>
              <Link
                to="/shop?onSale=true"
                className="inline-flex h-13 items-center rounded-full border border-cognac/60 px-7 text-base font-medium text-ink transition hover:border-cognac hover:bg-paper"
              >
                View sale
              </Link>
            </div>

            {colors.length ? (
              <div className="mt-10 flex items-center gap-3" aria-hidden="true">
                <div className="flex -space-x-1.5">
                  {colors.slice(0, 8).map((color) => (
                    <span key={color._id} className="size-7 rounded-full border-2 border-sand shadow-sm" style={{ backgroundColor: color.hexCode }} />
                  ))}
                </div>
                <span className="text-sm text-muted">{colors.length} colours</span>
              </div>
            ) : null}
          </div>

          {/* On wide screens the picture runs to the window's edge. */}
          <div className="relative -mx-4 sm:mx-0 lg:absolute lg:inset-y-0 lg:right-0 lg:w-1/2">
            {image ? (
              <img
                src={image}
                alt=""
                className="aspect-[16/13] w-full object-cover sm:rounded-card lg:aspect-auto lg:h-full lg:rounded-none lg:[clip-path:polygon(14%_0,100%_0,100%_100%,0_100%)]"
              />
            ) : (
              <HeroArt className="aspect-[16/15] h-auto w-full sm:rounded-card lg:aspect-auto lg:h-full lg:rounded-none lg:[clip-path:polygon(14%_0,100%_0,100%_100%,0_100%)]" />
            )}
          </div>
        </div>
      </section>
      <FindStrapBand />
    </>
  )
}

function StrapTypes({ title, eyebrow }) {
  const { data: types = [] } = useStrapTypes()
  if (!types.length) return null

  return (
    <section className="container-page py-16">
      <SectionHeading eyebrow={eyebrow} title={title} action={{ label: 'View all', to: '/shop' }} />
      {/* Phones scroll the cards sideways, so no card is left alone on a row. */}
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-5">
        {types.map((type) => (
          <li key={type._id} className="w-[44%] shrink-0 snap-start sm:w-auto">
            <Link
              to={`/shop?category=${type.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface transition hover:border-cognac hover:shadow-md"
            >
              {/* The category photo from Catalog settings, else our drawing of the material. */}
              <span className="block aspect-[4/3] overflow-hidden bg-sand">
                {type.image ? (
                  <img src={thumbnail(type.image)} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
                ) : (
                  <StrapTypeArt name={`${type.name} ${type.slug}`} className="size-full transition duration-500 group-hover:scale-105" />
                )}
              </span>
              <span className="flex flex-1 flex-col p-4">
                <span className="font-display text-xl">{type.name.replace(/ Straps$/, '')}</span>
                {type.description ? <span className="mt-1 line-clamp-2 text-sm text-muted">{type.description}</span> : null}
                <span className="mt-auto flex items-center gap-1 pt-3 text-sm font-medium text-ink-soft group-hover:text-cognac">
                  Shop now
                  <Icon name="arrowRight" className="size-4 transition group-hover:translate-x-0.5" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProductRow({ eyebrow, title, params, action, limit = 4 }) {
  const { data, isLoading, isError, error, refetch } = useProducts({ limit, ...params })
  const products = data?.data || []

  if (!isLoading && !isError && products.length === 0) return null

  return (
    <section className="container-page py-12">
      <SectionHeading eyebrow={eyebrow} title={title} action={action} />
      {isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <ProductGrid products={products} loading={isLoading} skeletonCount={limit} />
      )}
    </section>
  )
}

function LugWidths({ title, eyebrow }) {
  const { data: widths = [] } = useLugWidths()
  if (!widths.length) return null

  return (
    <section className="bg-surface py-16">
      <div className="container-page">
        <SectionHeading eyebrow={eyebrow} title={title} />
        <div className="flex flex-wrap gap-3">
          {widths.map((width) => (
            <Link
              key={width._id}
              to={`/shop?lugWidth=${width.label}`}
              className="rounded-full border border-line px-6 py-3 text-sm font-medium transition hover:border-ink hover:bg-ink hover:text-paper"
            >
              {width.label}
            </Link>
          ))}
        </div>
        <p className="mt-6 max-w-2xl text-sm text-muted">
          Lug width is the gap between the lugs where the strap attaches, usually engraved on the back of the watch
          or listed in its manual. Not sure?{' '}
          <Link to="/find-my-strap" className="font-medium text-ink underline underline-offset-2">
            Let Find My Strap work it out
          </Link>
          .
        </p>
      </div>
    </section>
  )
}

function SmartwatchBrands({ title, eyebrow }) {
  const { data: brands = [] } = useWatchBrands()
  const smart = brands.filter((brand) => brand.type === 'smart')
  if (!smart.length) return null

  return (
    <section className="container-page py-16">
      <SectionHeading eyebrow={eyebrow} title={title} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {smart.map((brand) => (
          <Link
            key={brand._id}
            to={`/watches/${brand.slug}`}
            className="group flex items-center justify-between rounded-card bg-brand px-5 py-6 text-white transition hover:bg-brand/90"
          >
            <span className="font-display text-xl">{brand.name}</span>
            <Icon name="arrowRight" className="size-5 transition group-hover:translate-x-1" />
          </Link>
        ))}
      </div>
    </section>
  )
}

function CraftStory({ title }) {
  return (
    <section className="bg-cognac-soft">
      <div className="container-page grid gap-8 py-16 lg:grid-cols-2 lg:items-center">
        <h2 className="text-3xl sm:text-4xl">{title}</h2>
        <div className="space-y-4 text-ink-soft">
          <p>
            Every strap is listed with its exact lug width and fitting, so what arrives is what fits. Smartwatch bands
            are matched to each model and size.
          </p>
          <p>Choose from full-grain leather, suede, sailcloth, FKM rubber and nylon, in the colours you actually wear.</p>
        </div>
      </div>
    </section>
  )
}

/** Store rating and the latest good reviews; hidden until there is one. */
function CustomerReviews({ title, eyebrow }) {
  const { data } = useQuery({
    queryKey: ['reviewHighlights'],
    queryFn: () => reviewApi.highlights(3).then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
  if (!data?.items.length) return null
  const { summary, items } = data

  return (
    <section className="bg-surface py-16">
      <div className="container-page">
        <SectionHeading eyebrow={eyebrow} title={title} />
        <div className="-mt-2 mb-8 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <RatingStars value={summary.average} className="text-sm" />
          <span>
            <span className="font-semibold text-ink">{summary.average.toFixed(1)} out of 5</span> from{' '}
            {summary.count === 1 ? '1 verified review' : `${summary.count} verified reviews`}
          </span>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {items.map((review) => (
            <li key={review._id} className="flex flex-col rounded-card border border-line bg-paper p-6">
              <RatingStars value={review.rating} />
              {review.title ? <p className="mt-3 font-medium">{review.title}</p> : null}
              <p className="mt-2 line-clamp-4 flex-1 text-sm leading-relaxed text-ink-soft">{review.content}</p>
              <p className="mt-4 text-xs text-muted">
                {review.author} · Verified buyer ·{' '}
                <Link to={`/products/${review.product.slug}`} className="text-ink underline underline-offset-2">
                  {review.product.name}
                </Link>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** Newsletter sign-up. */
function Newsletter({ title, eyebrow }) {
  return (
    <section className="bg-brand text-white">
      <div className="container-page grid gap-8 py-14 lg:grid-cols-2 lg:items-center">
        <div>
          {eyebrow ? <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-forest-soft">{eyebrow}</p> : null}
          <h2 className="text-2xl text-white sm:text-3xl">{title}</h2>
          <p className="mt-3 text-sm text-white/75">New straps, fitting tips and member offers. No spam, and you can leave any time.</p>
        </div>
        <NewsletterForm id="newsletter-email" source="homepage" />
      </div>
    </section>
  )
}

/** What each homepage section type draws. Order and visibility come from store settings. */
const SECTIONS = {
  hero: Hero,
  strap_types: StrapTypes,
  best_sellers: (props) => (
    <ProductRow
      {...props}
      params={{ sort: 'best_selling', bestSeller: 'true' }}
      action={{ label: 'Shop best sellers', to: '/shop?bestSeller=true' }}
    />
  ),
  lug_widths: LugWidths,
  new_arrivals: (props) => (
    <ProductRow {...props} params={{ newArrival: 'true' }} action={{ label: 'See all new', to: '/shop?newArrival=true' }} />
  ),
  smartwatch_brands: SmartwatchBrands,
  craft_story: CraftStory,
  on_sale: (props) => (
    <ProductRow {...props} params={{ onSale: 'true' }} action={{ label: 'Shop the sale', to: '/shop?onSale=true' }} />
  ),
  reviews: CustomerReviews,
  newsletter: Newsletter,
  trust: TrustBlocks,
}

export default function HomePage() {
  const { homepageSections, storeName } = useSettings()
  useSeo({ description: 'Handcrafted watch straps in leather, suede, sailcloth, rubber and nylon. Pick your watch and see only the straps that fit it.' })
  const visible = homepageSections.filter((section) => section.isVisible && SECTIONS[section.type])
  // The page needs one h1: when the hero is hidden, give it a hidden one.
  const hasHero = visible.some((section) => section.type === 'hero')

  return (
    <>
      {hasHero ? null : <h1 className="sr-only">{storeName}</h1>}
      {visible.map(({ type, title, eyebrow, limit, image }) => {
        const Section = SECTIONS[type]
        return <Section key={type} title={title} eyebrow={eyebrow} limit={limit} image={image} />
      })}
    </>
  )
}
