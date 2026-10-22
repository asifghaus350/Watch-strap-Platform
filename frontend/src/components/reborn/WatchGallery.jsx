import { useState } from 'react'

import { thumbnail } from '../../utils/images'
import Icon from '../common/Icon'
import { Modal } from '../common/Modal'

/**
 * Watch photos (M11 Part 3): thumbnails beside the large photo on wide
 * screens, under it on phones. Hovering the large photo magnifies the spot
 * under the pointer; "Zoom" opens it full size.
 *
 * `onPick(image)` lets the page take over a thumbnail click (a photo of
 * another dial colour selects that colour; it returns true then), and
 * `initialImage` opens the gallery on that photo.
 */
export default function WatchGallery({ images, name, onPick, initialImage, labelFor }) {
  const [index, setIndex] = useState(() => Math.max(0, images.indexOf(initialImage)))
  const [zoomOpen, setZoomOpen] = useState(false)
  const [origin, setOrigin] = useState(null)
  const current = images[Math.min(index, images.length - 1)]

  const onMove = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    setOrigin(`${((event.clientX - box.left) / box.width) * 100}% ${((event.clientY - box.top) / box.height) * 100}%`)
  }

  return (
    <div className="flex flex-col-reverse gap-3 lg:sticky lg:top-28 lg:flex-row lg:self-start">
      {images.length > 1 ? (
        <ul className="grid grid-cols-5 gap-2 lg:flex lg:w-20 lg:shrink-0 lg:flex-col" aria-label="Photos">
          {images.map((image, i) => (
            <li key={image}>
              <button
                type="button"
                onClick={() => {
                  if (!onPick?.(image)) setIndex(i)
                }}
                aria-label={labelFor?.(image) || `Show photo ${i + 1} of ${images.length}`}
                aria-current={i === index}
                className={`block aspect-square w-full overflow-hidden rounded-lg border-2 ${i === index ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'}`}
              >
                <img src={thumbnail(image)} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="relative w-full min-w-0 flex-1 lg:self-start">
        <div
          className="aspect-square overflow-hidden rounded-card bg-sand"
          onMouseMove={onMove}
          onMouseLeave={() => setOrigin(null)}
        >
          {current ? (
            <img
              src={current}
              alt={name}
              className="size-full object-cover transition-transform duration-200"
              style={origin ? { transform: 'scale(1.8)', transformOrigin: origin } : undefined}
            />
          ) : null}
        </div>
        {current ? (
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-2 text-xs font-medium shadow-sm hover:bg-surface"
          >
            <Icon name="search" className="size-4" />
            Zoom
          </button>
        ) : null}
      </div>

      <Modal open={zoomOpen} onClose={() => setZoomOpen(false)} title={name} size="lg">
        {current ? <img src={current} alt={name} className="mx-auto max-h-[75vh] w-auto rounded-lg" /> : null}
      </Modal>
    </div>
  )
}
