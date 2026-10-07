import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { contentApi } from '../../api/endpoints'

import { site } from '../../config/site'
import { useAuth } from '../../context/AuthContext'
import { useStrapTypes } from '../../hooks/queries'
import { useSettings } from '../../hooks/useSettings'
import Icon from '../common/Icon'

const TRUST_ICONS = ['shield', 'truck', 'check']

export function TrustBlocks({ title = 'Why shop with us' }) {
  return (
    <section className="bg-forest text-white" aria-labelledby="trust-heading">
      <h2 id="trust-heading" className="sr-only">
        {title}
      </h2>
      <div className="container-page grid gap-8 py-12 sm:grid-cols-3">
        {site.trustBlocks.map((block, index) => (
          <div key={block.title} className="flex gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10">
              <Icon name={TRUST_ICONS[index]} />
            </span>
            <div>
              <h3 className="font-sans text-base font-semibold">{block.title}</h3>
              <p className="mt-1 text-sm text-forest-soft">{block.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const SOCIAL = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['x', 'X'],
  ['youtube', 'YouTube'],
]

const linkClass = 'text-sm text-sand/75 hover:text-white'

function Column({ title, children }) {
  return (
    <div>
      <h3 className="font-sans text-sm font-semibold uppercase tracking-wider text-white">{title}</h3>
      <div className="mt-4">{children}</div>
    </div>
  )
}

function LinkList({ links }) {
  return (
    <ul className="space-y-2.5">
      {links.map((link) => (
        <li key={link.to}>
          <Link to={link.to} className={linkClass}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function Footer() {
  const settings = useSettings()
  const social = SOCIAL.filter(([key]) => settings.social?.[key])
  const { data: strapTypes = [] } = useStrapTypes()
  const { isAuthenticated } = useAuth()
  // Published pages: help pages join About, policies the bottom bar.
  const { data: pages = [] } = useQuery({
    queryKey: ['pages'],
    queryFn: () => contentApi.pages().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
  const pageLinks = (placement) =>
    pages.filter((page) => page.placement === placement).map((page) => ({ label: page.title, to: `/pages/${page.slug}` }))

  const phoneHref = settings.supportPhone ? `tel:${settings.supportPhone.replace(/[^+\d]/g, '')}` : null
  const whatsappHref = settings.whatsappNumber
    ? `https://wa.me/91${settings.whatsappNumber}?text=${encodeURIComponent(`Hi ${settings.storeName}, I need help with`)}`
    : null

  return (
    <footer className="bg-ink text-sand">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[1.25fr_0.85fr_1fr_1.3fr_1fr_1.3fr] lg:gap-8">
        <div className="sm:col-span-2 md:col-span-3 lg:col-span-1">
          <p className="font-display text-2xl text-white">{settings.storeName}</p>
          {settings.tagline ? <p className="mt-3 max-w-xs text-sm text-sand/70">{settings.tagline}</p> : null}
        </div>

        <Column title="Shop">
          <LinkList
            links={[
              { label: 'All straps', to: '/shop' },
              ...strapTypes.map((category) => ({ label: category.name, to: `/shop?category=${category.slug}` })),
              { label: 'Sale', to: '/shop?onSale=true' },
            ]}
          />
        </Column>

        <Column title="Find your fit">
          <LinkList
            links={[
              { label: 'Find my strap', to: '/find-my-strap' },
              { label: 'Apple Watch straps', to: '/find-my-strap?brand=apple' },
              { label: '20mm straps', to: '/shop?lugWidth=20mm' },
              { label: '22mm straps', to: '/shop?lugWidth=22mm' },
            ]}
          />
        </Column>

        <Column title="Contact us">
          <ul className="space-y-2.5 text-sm">
            {phoneHref ? (
              <li>
                <a href={phoneHref} className="inline-flex items-center gap-2 text-sand/75 hover:text-white">
                  <Icon name="phone" className="size-4 shrink-0" />
                  {settings.supportPhone}
                </a>
              </li>
            ) : null}
            <li>
              <a href={`mailto:${settings.supportEmail}`} className="inline-flex items-center gap-2 [overflow-wrap:anywhere] text-sand/75 hover:text-white">
                <Icon name="mail" className="size-4 shrink-0" />
                {settings.supportEmail}
              </a>
            </li>
            <li>
              <Link to="/faq" className={linkClass}>
                Help &amp; FAQs
              </Link>
            </li>
            <li>
              <Link to="/account/orders" className={linkClass}>
                Track my order
              </Link>
            </li>
            <li>
              <Link to={isAuthenticated ? '/account' : '/login'} className={linkClass}>
                {isAuthenticated ? 'My account' : 'Sign in'}
              </Link>
            </li>
          </ul>
        </Column>

        <Column title="About">
          <LinkList links={[{ label: 'Journal', to: '/blog' }, ...pageLinks('help')]} />
        </Column>

        <Column title="Follow us">
          {social.length ? (
            <ul className="flex flex-wrap gap-2" aria-label="Follow us">
              {social.map(([key, label]) => (
                <li key={key}>
                  <a
                    href={settings.social[key]}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${settings.storeName} on ${label}`}
                    className="flex size-10 items-center justify-center rounded-full bg-white/10 text-sand transition hover:bg-white hover:text-ink"
                  >
                    <Icon name={key} className="size-[18px]" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className={`${social.length ? 'mt-5' : ''} inline-flex items-center gap-2 text-sm font-medium text-white hover:underline`}
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#25D366] text-white">
                <Icon name="whatsapp" className="size-[18px]" />
              </span>
              Chat with us on WhatsApp
            </a>
          ) : null}
          {settings.businessHours ? (
            <div className={`${social.length || whatsappHref ? 'mt-5' : ''} text-sm`}>
              <p className="flex items-center gap-2 font-medium text-white">
                <Icon name="clock" className="size-4" />
                Opening hours
              </p>
              <p className="mt-1 text-sand/75">{settings.businessHours}</p>
              {settings.supportHours ? <p className="mt-1 text-xs text-sand/60">{settings.supportHours}</p> : null}
            </div>
          ) : null}
        </Column>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-3 py-5 text-xs text-sand/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {settings.storeName} · Prices in INR, inclusive of taxes
          </p>
          {pageLinks('policy').length ? (
            <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Policies">
              {pageLinks('policy').map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </footer>
  )
}
