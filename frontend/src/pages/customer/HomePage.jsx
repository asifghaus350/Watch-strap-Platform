import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import Icon from '../../components/common/Icon'
import { Button, ErrorState, SectionHeading } from '../../components/common/ui'
import { TrustBlocks } from '../../components/layout/Footer'
import { ProductGrid } from '../../components/product/ProductCard'
import { useColors, useLugWidths, useProducts, useStrapTypes, useWatchBrands } from '../../hooks/queries'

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

function Hero() {
  const { data: colors = [] } = useColors()

  return (
    <section className="relative overflow-hidden bg-sand">
      <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-[1.2fr_1fr] lg:py-24">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">Handcrafted watch straps</p>
          <h1 className="mt-4 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
            The right strap for the watch you already love.
          </h1>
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

function StrapTypes() {
  const { data: types = [] } = useStrapTypes()
  if (!types.length) return null

  return (
    <section className="container-page py-16">
      <SectionHeading eyebrow="Shop by strap type" title="Find your material" action={{ label: 'View all', to: '/shop' }} />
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

function ProductRow({ eyebrow, title, params, action }) {
  const { data, isLoading, isError, error, refetch } = useProducts({ limit: 4, ...params })
  const products = data?.data || []

  if (!isLoading && !isError && products.length === 0) return null

  return (
    <section className="container-page py-12">
      <SectionHeading eyebrow={eyebrow} title={title} action={action} />
      {isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <ProductGrid products={products} loading={isLoading} skeletonCount={4} />
      )}
    </section>
  )
}

function LugWidths() {
  const { data: widths = [] } = useLugWidths()
  if (!widths.length) return null

  return (
    <section className="bg-surface py-16">
      <div className="container-page">
        <SectionHeading eyebrow="Shop by lug width" title="Know your width? Start here." />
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

function SmartwatchBrands() {
  const { data: brands = [] } = useWatchBrands()
  const smart = brands.filter((brand) => brand.type === 'smart')
  if (!smart.length) return null

  return (
    <section className="container-page py-16">
      <SectionHeading eyebrow="Smartwatch straps" title="Made for your smartwatch" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {smart.map((brand) => (
          <Link
            key={brand._id}
            to={`/find-my-strap?brand=${brand.slug}`}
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

function CraftStory() {
  return (
    <section className="bg-cognac-soft">
      <div className="container-page grid gap-8 py-16 lg:grid-cols-2 lg:items-center">
        <h2 className="text-3xl sm:text-4xl">Straps built around the watch, not the other way round.</h2>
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

export default function HomePage() {
  return (
    <>
      <Hero />
      <StrapTypes />
      <ProductRow
        eyebrow="Customer favourites"
        title="Best sellers"
        params={{ sort: 'best_selling', bestSeller: 'true' }}
        action={{ label: 'Shop best sellers', to: '/shop?bestSeller=true' }}
      />
      <LugWidths />
      <ProductRow
        eyebrow="Just in"
        title="New arrivals"
        params={{ newArrival: 'true' }}
        action={{ label: 'See all new', to: '/shop?newArrival=true' }}
      />
      <SmartwatchBrands />
      <CraftStory />
      <ProductRow
        eyebrow="Limited time"
        title="On sale"
        params={{ onSale: 'true' }}
        action={{ label: 'Shop the sale', to: '/shop?onSale=true' }}
      />
      <TrustBlocks />
    </>
  )
}
