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
  ['youtube', 'YouTube'],
]

export default function Footer() {
  const settings = useSettings()
  const social = SOCIAL.filter(([key]) => settings.social[key])
  const { data: strapTypes = [] } = useStrapTypes()
  const { isAuthenticated } = useAuth()
  // Published pages: help pages join the Help column, policies the bottom bar.
  const { data: pages = [] } = useQuery({
    queryKey: ['pages'],
    queryFn: () => contentApi.pages().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
  const pageLinks = (placement) =>
    pages.filter((page) => page.placement === placement).map((page) => ({ label: page.title, to: `/pages/${page.slug}` }))

  const columns = [
    {
      title: 'Shop',
      links: [
        { label: 'All straps', to: '/shop' },
        ...strapTypes.map((category) => ({ label: category.name, to: `/shop?category=${category.slug}` })),
        { label: 'Sale', to: '/shop?onSale=true' },
      ],
    },
    {
      title: 'Find your fit',
      links: [
        { label: 'Find my strap', to: '/find-my-strap' },
        { label: 'Apple Watch straps', to: '/find-my-strap?brand=apple' },
        { label: '20mm straps', to: '/shop?lugWidth=20mm' },
        { label: '22mm straps', to: '/shop?lugWidth=22mm' },
      ],
    },
    {
      title: 'Help',
      links: [{ label: 'FAQ', to: '/faq' }, { label: 'Journal', to: '/blog' }, ...pageLinks('help')],
    },
    {
      title: 'Account',
      links: isAuthenticated
        ? [
            { label: 'My account', to: '/account' },
            { label: 'My orders', to: '/account/orders' },
            { label: 'Wishlist', to: '/account/wishlist' },
            { label: 'Addresses', to: '/account/addresses' },
          ]
        : [
            { label: 'Sign in', to: '/login' },
            { label: 'Create account', to: '/register' },
          ],
    },
  ]

  return (
    <footer className="bg-ink text-sand">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <p className="font-display text-2xl text-white">{settings.storeName}</p>
          {settings.tagline ? <p className="mt-3 max-w-xs text-sm text-sand/70">{settings.tagline}</p> : null}
          <p className="mt-6 text-sm">
            <a href={`mailto:${settings.supportEmail}`} className="break-all underline-offset-4 hover:underline">
              {settings.supportEmail}
            </a>
          </p>
          {settings.supportPhone ? (
            <p className="mt-1 text-sm">
              <a href={`tel:${settings.supportPhone.replace(/[^+\d]/g, '')}`} className="underline-offset-4 hover:underline">
                {settings.supportPhone}
              </a>
            </p>
          ) : null}
          {settings.supportHours ? <p className="mt-1 text-xs text-sand/60">{settings.supportHours}</p> : null}
          {social.length ? (
            <ul className="mt-5 flex gap-4 text-sm" aria-label="Follow us">
              {social.map(([key, label]) => (
                <li key={key}>
                  <a href={settings.social[key]} target="_blank" rel="noreferrer" className="text-sand/75 hover:text-white">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {columns.map((column) => (
          <div key={column.title}>
            <h3 className="font-sans text-sm font-semibold uppercase tracking-wider text-white">{column.title}</h3>
            <ul className="mt-4 space-y-2.5">
              {column.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="text-sm text-sand/75 hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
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
