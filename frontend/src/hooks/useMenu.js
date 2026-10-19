import { useQuery } from '@tanstack/react-query'

import { contentApi } from '../api/endpoints'
import { useColors, useLugWidths, useMaterials, useStrapTypes, useWatchBrands } from './queries'
import { useRebornBrands } from './useReborn'

/**
 * Navigation built from live catalog data, so new categories, brands or
 * widths appear in the menu without code changes.
 *
 * Each section: { key, label, to?, links?: [{ label, to, swatch? }], extra?: { title, links } }
 */
export function useMenu() {
  const strapTypes = useStrapTypes()
  const brands = useWatchBrands()
  const lugWidths = useLugWidths()
  const materials = useMaterials()
  const colors = useColors()
  const rebornBrands = useRebornBrands()
  // Published pages (shared with the footer); "guide" pages list under Watch brands.
  const pages = useQuery({
    queryKey: ['pages'],
    queryFn: () => contentApi.pages().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
  const guides = (pages.data || [])
    .filter((page) => page.placement === 'guide')
    .map((page) => ({ label: page.title, to: `/pages/${page.slug}` }))

  const brandLinks = (type) =>
    (brands.data || [])
      .filter((brand) => brand.type === type)
      .map((brand) => ({ label: brand.name, to: `/watches/${brand.slug}` }))

  return [
    {
      key: 'strap-type',
      label: 'Strap type',
      links: [
        { label: 'Shop all straps', to: '/shop' },
        { label: 'Strap sets', to: '/sets' },
        ...(strapTypes.data || []).map((category) => ({
          label: category.name,
          to: `/shop?category=${category.slug}`,
        })),
      ],
    },
    // Watch Reborn (M11): the watch shop, one menu next to the strap menus.
    {
      key: 'all-watches',
      label: 'All watches',
      links: [
        { label: 'Shop all watches', to: '/reborn/watches' },
        { label: 'New watches', to: '/reborn/new' },
        { label: 'Vintage watches', to: '/reborn/vintage' },
        { label: 'Watch Reborn home', to: '/reborn' },
      ],
      extra: rebornBrands.data?.length
        ? { title: 'Brands', links: rebornBrands.data.map((brand) => ({ label: brand.name, to: `/reborn/brand/${brand.slug}` })) }
        : undefined,
    },
    { key: 'smartwatch', label: 'Smartwatch', links: brandLinks('smart') },
    {
      key: 'brands',
      label: 'Watch brands',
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
