import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { newsletterApi, reviewApi } from '../../api/endpoints'

import Icon from '../../components/common/Icon'
import { Button, ErrorState, SectionHeading } from '../../components/common/ui'
import { TrustBlocks } from '../../components/layout/Footer'
import { ProductGrid } from '../../components/product/ProductCard'
import RatingStars from '../../components/product/RatingStars'
import { useColors, useLugWidths, useProducts, useStrapTypes, useWatchBrands } from '../../hooks/queries'
import { useSettings } from '../../hooks/useSettings'

function HeroPicker() {
  const navigate = useNavigate()
  const { data: brands = [] } = useWatchBrands()
  const [brand, setBrand] = useState('')

  const smart = brands.filter((b) => b.type === 'smart')
  const traditional = brands.filter((b) => b.type === 'traditional')

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        navigate(brand ? `/find-my-strap?brand=${brand}` : '/find-my-strap')
      }}
      className="rounded-card bg-surface p-5 shadow-xl shadow-ink/10 sm:p-6"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-forest">
        <Icon name="watch" className="size-4" />
        Find my strap
      </p>
      <p className="mt-1 text-sm text-muted">Pick your watch. We show only the straps that fit it.</p>

      <label htmlFor="hero-brand" className="mt-5 block text-xs font-medium uppercase tracking-wider text-ink-soft">
        Watch brand
      </label>
      <select
        id="hero-brand"
        value={brand}
        onChange={(event) => setBrand(event.target.value)}
        className="mt-2 h-12 w-full rounded-lg border border-line bg-paper px-3 text-sm focus:border-ink focus:outline-none"
      >
        <option value="">Choose a brand…</option>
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

      <Button type="submit" variant="accent" size="lg" className="mt-4 w-full">
        Show my straps
        <Icon name="arrowRight" className="size-4" />
      </Button>

      <p className="mt-4 text-center text-xs text-muted">
        Watch not listed?{' '}
        <Link to="/find-my-strap?by=width" className="font-medium text-ink underline underline-offset-2">
          Search by lug width
        </Link>
      </p>
    </form>
  )
}

function Hero({ title, eyebrow }) {
  const { data: colors = [] } = useColors()

  return (
    <section className="relative overflow-hidden bg-sand">
      <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-[1.2fr_1fr] lg:py-24">
        <div>
          {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">{eyebrow}</p> : null}
          <h1 className="mt-4 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{title}</h1>
          <p className="mt-5 max-w-xl text-base text-ink-soft sm:text-lg">
            Leather, suede, sailcloth, rubber and nylon straps from 16 to 24mm, plus bands for Apple Watch, Pixel
            Watch and Garmin.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button to="/shop" size="lg">
              Shop all straps
            </Button>
            <Button to="/shop?onSale=true" variant="outline" size="lg">
              View sale
            </Button>
          </div>

          {colors.length ? (
            <div className="mt-10 flex items-center gap-3" aria-hidden="true">
              <div className="flex -space-x-1.5">
                {colors.slice(0, 8).map((color) => (
                  <span
                    key={color._id}
                    className="size-6 rounded-full border-2 border-sand"
                    style={{ backgroundColor: color.hexCode }}
                  />
                ))}
              </div>
              <span className="text-sm text-muted">{colors.length} colours</span>
            </div>
          ) : null}
        </div>

        <HeroPicker />
      </div>
    </section>
  )
}

function StrapTypes({ title, eyebrow }) {
  const { data: types = [] } = useStrapTypes()
  if (!types.length) return null

  return (
    <section className="container-page py-16">
      <SectionHeading eyebrow={eyebrow} title={title} action={{ label: 'View all', to: '/shop' }} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {types.map((type) => (
          <Link
            key={type._id}
            to={`/shop?category=${type.slug}`}
            className="group flex aspect-[4/3] flex-col justify-between rounded-card border border-line bg-surface p-5 transition hover:border-cognac hover:shadow-md"
          >
            <span className="font-display text-xl">{type.name.replace(/ Straps$/, '')}</span>
            <span className="flex items-center gap-1 text-sm text-muted group-hover:text-cognac">
              Shop now
              <Icon name="arrowRight" className="size-4" />
            </span>
          </Link>
        ))}
      </div>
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
            className="group flex items-center justify-between rounded-card bg-forest px-5 py-6 text-white transition hover:bg-forest/90"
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
                <Link to={`/products/${review.product.slug}`} className="text-ink underline-offset-2 hover:underline">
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
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ status: 'idle', message: '' })

  const submit = async (event) => {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setState({ status: 'error', message: 'Enter a valid email address' })
      return
    }
    setState({ status: 'sending', message: '' })
    try {
      const response = await newsletterApi.subscribe(email.trim(), 'homepage')
      setState({ status: 'done', message: response.message })
      setEmail('')
    } catch (error) {
      setState({ status: 'error', message: error.fieldErrors?.email || error.message })
    }
  }

  return (
    <section className="bg-forest text-white">
      <div className="container-page grid gap-8 py-14 lg:grid-cols-2 lg:items-center">
        <div>
          {eyebrow ? <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-forest-soft">{eyebrow}</p> : null}
          <h2 className="text-2xl text-white sm:text-3xl">{title}</h2>
          <p className="mt-3 text-sm text-white/75">New straps, fitting tips and member offers. No spam, and you can leave any time.</p>
        </div>
        <form onSubmit={submit} noValidate className="w-full">
          <label htmlFor="newsletter-email" className="sr-only">
            Email address
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="newsletter-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                if (state.status === 'error') setState({ status: 'idle', message: '' })
              }}
              aria-invalid={state.status === 'error'}
              aria-describedby="newsletter-status"
              className="h-12 min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-5 text-sm text-white placeholder:text-white/50 focus:border-white focus:outline-none"
            />
            <Button type="submit" variant="accent" size="lg" loading={state.status === 'sending'}>
              Subscribe
            </Button>
          </div>
          <p id="newsletter-status" role="status" className={`mt-3 min-h-5 text-sm ${state.status === 'error' ? 'text-[#ffb4a8]' : 'text-white/80'}`}>
            {state.message}
          </p>
        </form>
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
  const visible = homepageSections.filter((section) => section.isVisible && SECTIONS[section.type])
  // The page needs one h1: when the hero is hidden, give it a hidden one.
  const hasHero = visible.some((section) => section.type === 'hero')

  return (
    <>
      {hasHero ? null : <h1 className="sr-only">{storeName}</h1>}
      {visible.map(({ type, title, eyebrow, limit }) => {
        const Section = SECTIONS[type]
        return <Section key={type} title={title} eyebrow={eyebrow} limit={limit} />
      })}
    </>
  )
}
