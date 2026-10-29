/**
 * The small version of an image, for cards, carts and tables.
 *
 * - Photos uploaded since C36 are stored as "<id>-1600.webp" with a
 *   "<id>-480.webp" thumbnail next to them (backend imageProcessor.js).
 * - Cloudinary images are scaled by Cloudinary itself.
 * - Anything else (older uploads, placeholders, other sites) is returned
 *   as it is, so the page never asks for a file that does not exist.
 */
const THUMB_WIDTH = 480

export const thumbnail = (url) => {
  if (!url || typeof url !== 'string') return url
  if (/\/uploads\/.+-1600\.webp$/.test(url)) return url.replace(/-1600\.webp$/, `-${THUMB_WIDTH}.webp`)
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(v\d+\/)/.test(url)) {
    return url.replace('/image/upload/', `/image/upload/c_limit,w_${THUMB_WIDTH},q_auto,f_auto/`)
  }
  return url
}

/** A product's main photo: its own, else its first colour's (a strap may keep every photo on its variants). */
export const productPhoto = (product) =>
  product?.images?.[0] || product?.variants?.find((variant) => variant.images?.length)?.images[0] || null
