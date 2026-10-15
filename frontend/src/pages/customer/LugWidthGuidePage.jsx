import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'

import { productApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button } from '../../components/common/ui'
import FormField from '../../components/common/FormField'
import { useLugWidths } from '../../hooks/queries'
import { useSeo } from '../../hooks/useSeo'
import {
  CARD_SHORT_SIDE_MM,
  DEFAULT_PX_PER_MM,
  MAX_PX_PER_MM,
  MIN_PX_PER_MM,
  TYPICAL_WIDTHS,
  adviseLugWidth,
  clearRulerScale,
  readRulerScale,
  saveRulerScale,
} from '../../utils/lugWidth'

const FALLBACK_WIDTHS = [16, 18, 19, 20, 21, 22, 24]

/** A watch seen from above: the gap between the lugs is the strap's width. */
function LugDiagram({ size }) {
  const gap = size * 5
  const lug = 16
  const left = 160 - gap / 2
  const right = 160 + gap / 2

  return (
    <svg viewBox="0 0 320 280" className="mx-auto w-full max-w-sm" role="img" aria-label={`A watch with a ${size} mm gap between its lugs`}>
      {/* Strap ends */}
      <rect x={left + 1} y="0" width={gap - 2} height="96" rx="4" className="fill-cognac/70" />
      <rect x={left + 1} y="184" width={gap - 2} height="96" rx="4" className="fill-cognac/70" />
      {/* Lugs */}
      {[48, 184].map((y) => (
        <g key={y} className="fill-ink-soft">
          <rect x={left - lug} y={y} width={lug} height="48" rx="6" />
          <rect x={right} y={y} width={lug} height="48" rx="6" />
        </g>
      ))}
      {/* Spring bars */}
      <line x1={left - 4} x2={right + 4} y1="66" y2="66" className="stroke-paper" strokeWidth="3" strokeLinecap="round" />
      <line x1={left - 4} x2={right + 4} y1="214" y2="214" className="stroke-paper" strokeWidth="3" strokeLinecap="round" />
      {/* Case */}
      <circle cx="160" cy="140" r="78" className="fill-surface stroke-ink" strokeWidth="5" />
      <circle cx="160" cy="140" r="62" className="fill-sand" />
      <line x1="160" y1="140" x2="160" y2="96" className="stroke-ink" strokeWidth="4" strokeLinecap="round" />
      <line x1="160" y1="140" x2="190" y2="152" className="stroke-ink" strokeWidth="3" strokeLinecap="round" />
      {/* The measurement */}
      <g className="stroke-forest" strokeWidth="2">
        <line x1={left} x2={right} y1="30" y2="30" />
        <line x1={left} x2={left} y1="22" y2="38" />
        <line x1={right} x2={right} y1="22" y2="38" />
      </g>
      <text x="160" y="18" textAnchor="middle" className="fill-forest text-[15px] font-semibold">
        {size} mm
      </text>
    </svg>
  )
}

/** Straps in a lug width, with how many there are. */
function ShopSize({ size, widths }) {
  const width = widths.find((item) => item.value === size)
  const count = useQuery({
    queryKey: ['lugWidthCount', width?.label],
    queryFn: () => productApi.list({ lugWidth: width.label, limit: 1 }).then((envelope) => envelope.meta?.total ?? 0),
    enabled: Boolean(width),
    staleTime: 5 * 60 * 1000,
  })

  // Until the sizes we sell have loaded, say nothing about stock.
  if (!widths.length) return null
  if (!width) return <p className="text-sm text-ink-soft">We do not make {size} mm straps yet.</p>
  return (
    <Button to={`/shop?lugWidth=${width.label}`}>
      Shop {width.label} straps{typeof count.data === 'number' ? ` (${count.data})` : ''}
    </Button>
  )
}

/** Turns a typed measurement into a size, with advice for in-between and unstocked sizes. */
function MeasurementAdvice({ widths, onSize }) {
  const [text, setText] = useState('')
  const values = widths.map((width) => width.value)
  const mm = Number(text.replace(',', '.'))
  const advice = text.trim() ? adviseLugWidth(mm, values) : null

  return (
    <div>
      <div className="max-w-56">
        <FormField
          id="measurement"
          label="Your measurement (mm)"
          inputMode="decimal"
          placeholder="20"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            const next = adviseLugWidth(Number(event.target.value.replace(',', '.')), values)
            if (next) onSize(next.size)
          }}
        />
      </div>
      <div className="mt-3 min-h-12 text-sm" aria-live="polite">
        {text.trim() && !advice ? (
          <p className="text-sale">That does not look like a lug width. Measure the inside gap between two lugs: most are 12 to 26 mm.</p>
        ) : advice ? (
          <div className="space-y-1.5">
            <p className="text-base font-medium">
              {advice.certain ? `Your lug width is ${advice.size} mm.` : `Between ${advice.between[0]} and ${advice.between[1]} mm: most likely ${advice.size} mm.`}
            </p>
            {!advice.certain ? <p className="text-ink-soft">Most watches use even sizes. Measure once more, from the inside of one lug to the inside of the other.</p> : null}
            {!advice.stocked && values.length ? (
              <p className="text-ink-soft">
                We do not make {advice.size} mm straps yet.
                {advice.larger ? ` A soft ${advice.larger} mm leather strap often squeezes in.` : ''}
                {advice.smaller ? ` A ${advice.smaller} mm strap fits, with a small gap on each side.` : ''}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** A ruler at real size, once the customer has matched a bank card on the screen. */
function ScreenRuler({ size }) {
  const [scale, setScale] = useState(readRulerScale)
  const [setting, setSetting] = useState(false)
  const [draft, setDraft] = useState(() => readRulerScale() ?? DEFAULT_PX_PER_MM)
  const pxPerMm = scale ?? DEFAULT_PX_PER_MM
  const length = 40
  const nudge = (step) => setDraft((value) => Math.min(MAX_PX_PER_MM, Math.max(MIN_PX_PER_MM, Number((value + step).toFixed(2)))))

  if (setting) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">
          Hold any bank card flat against the screen, upright, and make the box exactly as wide as the card's short side. Then the ruler below shows real millimetres on this
          screen.
        </p>
        <div className="overflow-hidden">
          <div
            className="flex h-28 items-center justify-center rounded-lg border-2 border-dashed border-forest bg-forest-soft/40 text-xs text-forest"
            style={{ width: `${CARD_SHORT_SIDE_MM * draft}px` }}
            data-testid="card-box"
          >
            Card width
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => nudge(-0.02)} aria-label="Make the box narrower">
            <Icon name="minus" className="size-4" />
          </Button>
          <input
            type="range"
            min={MIN_PX_PER_MM}
            max={MAX_PX_PER_MM}
            step="0.01"
            value={draft}
            onChange={(event) => setDraft(Number(event.target.value))}
            aria-label="Box width"
            className="w-48 max-w-full accent-ink"
          />
          <Button type="button" variant="outline" size="sm" onClick={() => nudge(0.02)} aria-label="Make the box wider">
            <Icon name="plus" className="size-4" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              saveRulerScale(draft)
              setScale(draft)
              setSetting(false)
            }}
          >
            The box matches the card
          </Button>
          <Button type="button" variant="outline" onClick={() => setSetting(false)}>
            Cancel
          </Button>
        </div>
      </div>
    )
  }

  const width = length * pxPerMm
  return (
    <div className="space-y-4">
      <div className="overflow-hidden">
        <svg width={width} height="90" viewBox={`0 0 ${width} 90`} role="img" aria-label={`A ${length} mm ruler with a ${size} mm strap end`} className="block max-w-none">
          <rect x="0" y="0" width={size * pxPerMm} height="34" rx="3" className="fill-cognac/70" />
          <text x={(size * pxPerMm) / 2} y="22" textAnchor="middle" className="fill-paper text-[12px] font-semibold">
            {size} mm
          </text>
          <line x1="0" x2={width} y1="44" y2="44" className="stroke-ink" strokeWidth="1.5" />
          {Array.from({ length: length + 1 }, (_, mm) => (
            <g key={mm}>
              <line x1={mm * pxPerMm + 0.75} x2={mm * pxPerMm + 0.75} y1="44" y2={mm % 10 === 0 ? 66 : mm % 5 === 0 ? 60 : 52} className="stroke-ink" strokeWidth="1" />
              {mm % 10 === 0 ? (
                <text x={mm * pxPerMm} y="82" textAnchor={mm === 0 ? 'start' : mm === length ? 'end' : 'middle'} className="fill-ink-soft text-[11px]">
                  {mm}
                </text>
              ) : null}
            </g>
          ))}
        </svg>
      </div>
      <p className="text-sm text-ink-soft">
        {scale
          ? 'Lay the watch face down with one end of the lug gap at 0. The coloured bar is the strap size you picked.'
          : 'Not set for this screen yet, so the millimetres may be off. Set it with a bank card first.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={scale ? 'outline' : 'primary'} size="sm" onClick={() => setSetting(true)}>
          {scale ? 'Set the ruler again' : 'Set the ruler with a card'}
        </Button>
        {scale ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              clearRulerScale()
              setScale(null)
              setDraft(DEFAULT_PX_PER_MM)
            }}
          >
            Forget the setting
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function Step({ number, title, children }) {
  return (
    <li className="flex gap-4">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-paper">{number}</span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-1 text-sm text-ink-soft">{children}</p>
      </div>
    </li>
  )
}

export default function LugWidthGuidePage() {
  useSeo({ title: 'Lug width guide', description: 'Measure the gap between your watch lugs and find your strap size, with a ruler on your screen and advice for in-between sizes.' })
  const [searchParams] = useSearchParams()
  const { data } = useLugWidths()
  const widths = (data ?? []).filter((width) => width.value).sort((a, b) => a.value - b.value)
  const values = widths.length ? widths.map((width) => width.value) : FALLBACK_WIDTHS
  const requested = Number(searchParams.get('size'))
  const [size, setSize] = useState(requested >= 8 && requested <= 34 ? Math.round(requested) : 20)
  const [min, max] = [Math.min(values[0], size), Math.max(values[values.length - 1], size)]

  return (
    <div className="container-page py-10">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-cognac">Lug width guide</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">Find your strap size in a minute</h1>
        <p className="mt-3 text-ink-soft">
          The lug width is the gap between the two lugs of the watch case, where the strap fits. It is the one number you need for a traditional watch. Smartwatches use their
          own connectors instead:{' '}
          <Link to="/find-my-strap" className="font-medium text-ink underline underline-offset-4">
            find them by model
          </Link>
          .
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <section aria-labelledby="see-it" className="min-w-0 self-start rounded-card bg-sand/50 p-6 lg:sticky lg:top-40">
          <h2 id="see-it" className="font-sans text-base font-semibold">
            See it
          </h2>
          <LugDiagram size={size} />
          <label htmlFor="lug-size" className="mt-4 block text-sm font-medium">
            Lug width: {size} mm
          </label>
          <input
            id="lug-size"
            type="range"
            min={min}
            max={max}
            step="1"
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
            className="mt-2 w-full accent-ink"
          />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <ShopSize size={size} widths={widths} />
          </div>
        </section>

        <div className="min-w-0 space-y-10">
          <section aria-labelledby="measure-it">
            <h2 id="measure-it" className="text-2xl">
              Measure it
            </h2>
            <ol className="mt-5 space-y-4">
              <Step number="1" title="Take the strap off, or look between the lugs">
                Lay the watch face up. You need the inside gap between the two lugs on one side, not the width of the case.
              </Step>
              <Step number="2" title="Measure in millimetres">
                Use a ruler or calipers from the inside edge of one lug to the inside edge of the other. No ruler? Use the one on this page.
              </Step>
              <Step number="3" title="Type what you measured">
                We tell you the size, and what to do when it falls between two.
              </Step>
            </ol>
            <div className="mt-6">
              <MeasurementAdvice widths={widths} onSize={setSize} />
            </div>
          </section>

          <section aria-labelledby="ruler">
            <h2 id="ruler" className="text-2xl">
              A ruler on your screen
            </h2>
            <div className="mt-4">
              <ScreenRuler size={size} />
            </div>
          </section>

          <section aria-labelledby="other-ways">
            <h2 id="other-ways" className="text-2xl">
              Other ways to know
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-ink-soft">
              <li className="flex gap-3">
                <Icon name="watch" className="mt-0.5 size-5 shrink-0 text-cognac" />
                <span>
                  Know your watch model?{' '}
                  <Link to="/find-my-strap" className="font-medium text-ink underline underline-offset-4">
                    Find My Strap
                  </Link>{' '}
                  shows the straps that fit it.
                </span>
              </li>
              <li className="flex gap-3">
                <Icon name="tag" className="mt-0.5 size-5 shrink-0 text-cognac" />
                <span>Look on the back of your old strap: many have the size stamped near the buckle, like "20" or "20-18" (lug width, then buckle width).</span>
              </li>
              <li className="flex gap-3">
                <Icon name="help" className="mt-0.5 size-5 shrink-0 text-cognac" />
                <span>
                  Still unsure?{' '}
                  <Link to="/contact" className="font-medium text-ink underline underline-offset-4">
                    Ask us
                  </Link>{' '}
                  with your watch's model and we will tell you the size.
                </span>
              </li>
            </ul>

            <h3 className="mt-8 font-sans text-sm font-semibold">Rule of thumb from the case size</h3>
            <table className="mt-3 w-full max-w-md text-left text-sm">
              <caption className="sr-only">Typical lug widths by case diameter</caption>
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="py-2 font-medium">
                    Case diameter
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Usual lug width
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {TYPICAL_WIDTHS.map((row) => (
                  <tr key={row.cases}>
                    <td className="py-2">{row.cases}</td>
                    <td className="py-2">{row.width}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Only a guide: measuring is always better.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
