import { useQuery } from '@tanstack/react-query'

import { contentApi } from '../api/endpoints'
import { useColors, useLugWidths, useMaterials, useStrapTypes, useWatchBrands } from './queries'
import { useRebornBrands } from './useReborn'

/**
 * Navigation built from live catalog data, so new categories, brands or
 * widths appear in the menu without code changes.
 *
 * Each section: { key, label, to?, highlight?, links?: [{ label, to, swatch?, image?, logo?, meta? }],
 *   title?, text?, extra?: { title, text?, links }, feature?: { title, text, to, label } }
 * Links with `meta` (Watch Reborn brands) show as small cards with a photo.
 *
 * The strap shop and Watch Reborn (M11) have their own menus: `section` is
 * "straps" or "watches" (see useSection).
 */
export function useMenu(section = 'straps') {
  const strapTypes = useStrapTypes()
  const brands = useWatchBrands()
  const lugWidths = useLugWidths()
  const materials = useMaterials()
  const colors = useColors()
  const rebornBrands = useRebornBrands({ enabled: section === 'watches' })
  // Published pages (shared with the footer); "guide" pages list under Straps by watch.
  const pages = useQuery({
    queryKey: ['pages'],
    queryFn: () => contentApi.pages().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
  const guides = (pages.data || [])
    .filter((page) => page.placement === 'guide')
    .map((page) => ({ label: page.title, to: `/pages/${page.slug}` }))

  if (section === 'watches') {
    const makers = rebornBrands.data || []
    // A brand as a menu card: its tile photo (or newest watch), logo and what is on sale.
    const brandCard = (maker) => ({
      label: maker.name,
      to: `/reborn/brand/${maker.slug}`,
      image: maker.tileImage || null,
      logo: maker.logo || null,
      meta: [maker.counts?.new ? `${maker.counts.new} new` : null, maker.counts?.vintage ? `${maker.counts.vintage} vintage` : null]
        .filter(Boolean)
        .join(' · '),
    })
    const total = makers.reduce((sum, maker) => sum + (maker.counts?.new || 0) + (maker.counts?.vintage || 0), 0)
    return [
      { key: 'w-all', label: 'All watches', to: '/reborn/watches' },
      { key: 'w-new', label: 'New', to: '/reborn/new' },
      { key: 'w-vintage', label: 'Vintage', to: '/reborn/vintage' },
      {
        key: 'w-brands',
        label: 'Brands',
        title: 'Authorised brands',
        text: 'New watches with the official brand warranty',
        links: makers.filter((maker) => maker.isAuthorised).map(brandCard),
        extra: makers.some((maker) => !maker.isAuthorised)
          ? {
              title: 'Vintage makers',
              text: 'Pre-owned pieces, one of each',
              links: makers.filter((maker) => !maker.isAuthorised).map(brandCard),
            }
          : undefined,
        feature: {
          title: 'Every watch, one place',
          text: total ? `${total} watches on sale, new and vintage, from every brand.` : 'New and vintage watches from every brand.',
          to: '/reborn/watches',
          label: 'Shop all watches',
        },
      },
      { key: 'w-men', label: 'Men', to: '/reborn/watches?gender=men' },
      { key: 'w-women', label: 'Women', to: '/reborn/watches?gender=women' },
      { key: 'w-automatic', label: 'Automatic', to: '/reborn/watches?movement=automatic' },
      { key: 'w-budget', label: 'Under ₹5,000', to: '/reborn/watches?price=under-2000,2000-5000' },
    ]
  }

  const brandLinks = (type) =>
    (brands.data || [])
      .filter((brand) => brand.type === type)
      .map((brand) => ({ label: brand.name, to: `/watches/${brand.slug}` }))

  return [
    {
      key: 'strap-type',
      label: 'Strap type',
      // Desktop: cards with the category photo (Catalog settings) and its description.
      title: 'Shop by strap type',
      text: 'Pick the material, then the colour and width',
      links: (strapTypes.data || []).map((category) => ({
        label: category.name,
        to: `/shop?category=${category.slug}`,
        image: category.image || null,
        icon: 'strap',
        meta: category.description || '',
      })),
      extra: {
        title: 'Browse',
        links: [
          { label: 'Shop all straps', to: '/shop', icon: 'grid', meta: 'Every strap in one place' },
          { label: 'Strap sets', to: '/sets', icon: 'layers', meta: 'Two straps, one price' },
        ],
      },
      feature: {
        title: 'Not sure what fits?',
        text: 'Pick your watch and see only the straps made for it.',
        to: '/find-my-strap',
        label: 'Find my strap',
      },
    },
    { key: 'smartwatch', label: 'Smartwatch', links: brandLinks('smart') },
    {
      // Straps that fit a watch brand (the strap finder), not the watches we sell.
      key: 'brands',
      label: 'Straps by watch',
      links: [...brandLinks('traditional'), { label: 'All watch brands', to: '/watches' }],
      extra: guides.length ? { title: 'Brand guides', links: guides } : undefined,
    },
    {
      key: 'lug-width',
      label: 'Lug width',
      links: (lugWidths.data || []).map((width) => ({
        label: `${width.label} straps`,
        to: `/shop?lugWidth=${width.label}`,
      })),
      extra: { title: 'Not sure of your size?', links: [{ label: 'Lug width guide', to: '/lug-width-guide' }] },
    },
    {
      key: 'material',
      label: 'Material',
      links: (materials.data || []).map((material) => ({
        label: material.name,
        to: `/shop?material=${material.slug}`,
      })),
    },
    {
      key: 'colour',
      label: 'Colour',
      links: (colors.data || []).map((color) => ({
        label: color.name,
        to: `/shop?color=${color.slug}`,
        swatch: color.hexCode,
      })),
    },
    { key: 'sale', label: 'Sale', to: '/shop?onSale=true', highlight: true },
  ]
}
