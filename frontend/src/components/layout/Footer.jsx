import { Link } from 'react-router-dom'

import { site } from '../../config/site'
import { useAuth } from '../../context/AuthContext'
import { useStrapTypes } from '../../hooks/queries'
import Icon from '../common/Icon'

const TRUST_ICONS = ['shield', 'truck', 'check']

export function TrustBlocks() {
  return (
    <section className="bg-forest text-white">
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

export default function Footer() {
  const { data: strapTypes = [] } = useStrapTypes()
  const { isAuthenticated } = useAuth()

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
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-display text-2xl text-white">{site.name}</p>
          <p className="mt-3 max-w-xs text-sm text-sand/70">{site.tagline}</p>
          <p className="mt-6 text-sm">
            <a href={`mailto:${site.support.email}`} className="underline-offset-4 hover:underline">
              {site.support.email}
            </a>
          </p>
          <p className="mt-1 text-xs text-sand/60">{site.support.responseTime}</p>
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
        <p className="container-page py-5 text-xs text-sand/50">
          © {new Date().getFullYear()} {site.name} · Prices in INR, inclusive of taxes
        </p>
      </div>
    </footer>
  )
}
