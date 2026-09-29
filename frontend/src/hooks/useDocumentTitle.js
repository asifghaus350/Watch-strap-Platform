import { useEffect } from 'react'

import { site } from '../config/site'

/** Sets the browser tab title: "Leather Straps · Watch Strap Co." */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${site.name}` : site.name
  }, [title])
}
