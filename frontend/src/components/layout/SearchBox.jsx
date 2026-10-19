import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { rebornApi, searchApi } from '../../api/endpoints'
import { useRebornBrands } from '../../hooks/useReborn'
import { SECTIONS } from '../../hooks/useSection'
import { formatPrice } from '../../utils/format'
import Icon from '../common/Icon'
import { thumbnail } from '../../utils/images'

/** The text after a short pause, so a request is not sent for every key. */
function useDebounced(value, delay = 200) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Suggestions as one flat list of options, in the order they are shown. */
const optionsFrom = (data, term) => {
  if (!data) return []
  const options = []
  // Nothing matched what was typed, but a correction did (C39).
  if (data.didYouMean) {
    options.push({
      key: 'did-you-mean',
      group: '',
      label: `Did you mean “${data.didYouMean}”?`,
      to: `/shop?search=${encodeURIComponent(data.didYouMean)}`,
      icon: 'sparkle',
    })
  }
  for (const watch of data.watches) {
    const path = ['/watches', watch.brand, watch.series, watch.model].filter(Boolean).join('/')
    options.push({
      key: `w-${path}`,
      group: 'Watches',
      label: watch.label,
      hint: watch.kind === 'brand' ? 'All models' : 'Straps that fit',
      to: path,
      icon: 'watch',
    })
  }
  for (const width of data.lugWidths) {
    options.push({
      key: `l-${width.label}`,
      group: 'Lug width',
      label: `${width.label} straps`,
      to: `/shop?lugWidth=${encodeURIComponent(width.label)}`,
      icon: 'filter',
    })
  }
  for (const category of data.categories) {
    options.push({
      key: `c-${category.slug}`,
      group: 'Strap type',
      label: category.name,
      to: `/shop?category=${category.slug}`,
      icon: 'layers',
    })
  }
  for (const product of data.products) {
    options.push({
      key: `p-${product.slug}`,
      group: 'Straps',
      label: product.name,
      hint: product.fromPrice ? `From ${formatPrice(product.fromPrice)}` : '',
      image: product.image,
      to: `/products/${product.slug}`,
    })
  }
  options.push({
    key: 'search',
    group: '',
    label: `Search for “${term}”`,
    to: `/shop?search=${encodeURIComponent(term)}`,
    icon: 'search',
  })
  return options
}

/** Watch Reborn suggestions (M11): matching brands, then watches, then "search all watches". */
const watchOptionsFrom = (watches, brands, term) => {
  const lower = term.toLowerCase()
  const options = brands
    .filter((brand) => brand.name.toLowerCase().includes(lower))
    .map((brand) => ({ key: `b-${brand.slug}`, group: 'Brands', label: brand.name, hint: brand.isAuthorised ? 'Authorised dealer' : 'Vintage pieces', to: `/reborn/brand/${brand.slug}`, icon: 'tag' }))
  for (const watch of watches || []) {
    options.push({
      key: `rw-${watch.slug}`,
      group: 'Watches',
      label: watch.name,
      hint: `${watch.condition === 'vintage' ? 'Vintage · ' : ''}${watch.priceVaries ? 'From ' : ''}${formatPrice(watch.price)}${watch.sold ? ' · Sold' : ''}`,
      image: watch.image,
      to: `/reborn/watch/${watch.slug}`,
    })
  }
  options.push({ key: 'search', group: '', label: `Search watches for “${term}”`, to: `/reborn/watches?search=${encodeURIComponent(term)}`, icon: 'search' })
  return options
}

/**
 * The header search box. While typing (2+ letters) it suggests watches,
 * lug widths, strap types and straps; arrow keys move through them, Enter
 * opens one, Escape closes the list. Enter with nothing chosen searches
 * the shop, as before.
 *
 * In Watch Reborn (`section="watches"`) it searches watches instead:
 * brands and watches as you type, Enter goes to All watches.
 */
export default function SearchBox({ id, className = '', section = 'straps' }) {
  const watchMode = section === 'watches'
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const listId = useId()
  const box = useRef(null)
  const [term, setTerm] = useState(searchParams.get('search') || '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const query = useDebounced(term.trim())

  const suggestions = useQuery({
    queryKey: ['suggest', query.toLowerCase()],
    queryFn: ({ signal }) => searchApi.suggest(query, signal).then((envelope) => envelope.data),
    enabled: !watchMode && open && query.length >= 2,
    staleTime: 60 * 1000,
    retry: false,
  })
  const watchSuggestions = useQuery({
    queryKey: ['reborn', 'suggest', query.toLowerCase()],
    queryFn: () => rebornApi.watches({ search: query, limit: 6 }).then((envelope) => envelope.data),
    enabled: watchMode && open && query.length >= 2,
    staleTime: 60 * 1000,
    retry: false,
  })
  const brands = useRebornBrands({ enabled: watchMode })
  const options =
    query.length < 2 ? [] : watchMode ? watchOptionsFrom(watchSuggestions.data, brands.data || [], query) : optionsFrom(suggestions.data, query)
  const words = SECTIONS[watchMode ? 'watches' : 'straps']
  const showList = open && options.length > 0

  // A click outside closes the list.
  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => !box.current?.contains(event.target) && setOpen(false)
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  const go = (to) => {
    setOpen(false)
    setActive(-1)
    navigate(to)
  }

  const submit = (event) => {
    event.preventDefault()
    if (showList && active >= 0) return go(options[active].to)
    const value = term.trim()
    const listing = watchMode ? '/reborn/watches' : '/shop'
    return go(value ? `${listing}?search=${encodeURIComponent(value)}` : listing)
  }

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      setOpen(false)
      setActive(-1)
      return
    }
    if (!showList || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    // -1 is the text box itself; moving past either end wraps through it.
    setActive((current) => {
      const next = current + step
      if (next >= options.length) return -1
      if (next < -1) return options.length - 1
      return next
    })
  }

  const activeIndex = active < options.length ? active : -1

  return (
    <form ref={box} role="search" onSubmit={submit} className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        {words.searchLabel}
      </label>
      <input
        id={id}
        type="search"
        value={term}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        onChange={(event) => {
          setTerm(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={words.placeholder}
        className="h-11 w-full rounded-full border border-line bg-paper pl-11 pr-12 text-sm shadow-sm placeholder:text-muted focus:border-ink focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <button
        type="submit"
        aria-label={words.searchLabel}
        className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft hover:bg-sand hover:text-ink"
      >
        <Icon name="arrowRight" className="size-4" />
      </button>

      <ul
        id={listId}
        role="listbox"
        aria-label="Search suggestions"
        hidden={!showList}
        className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-card border border-line bg-surface p-2 shadow-lg"
      >
        {options.map((option, index) => {
          // A group's heading goes above its first option.
          const heading = option.group && option.group !== options[index - 1]?.group ? option.group : null
          return (
            <li key={option.key} role="presentation">
              {heading ? (
                <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">{heading}</p>
              ) : null}
              <div
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(option.to)}
                onMouseEnter={() => setActive(index)}
                className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm ${index === activeIndex ? 'bg-sand' : ''} ${
                  option.key === 'search' ? 'mt-1 border-t border-line pt-3 font-medium' : ''
                }`}
              >
                {option.image ? (
                  <img src={thumbnail(option.image)} alt="" className="size-9 shrink-0 rounded-md bg-sand object-cover" />
                ) : (
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-sand text-ink-soft">
                    <Icon name={option.icon} className="size-4" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{option.label}</span>
                  {option.hint ? <span className="block text-xs text-muted">{option.hint}</span> : null}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </form>
  )
}
