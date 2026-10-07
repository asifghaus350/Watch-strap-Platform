import { useEffect } from 'react'

import { useSettings } from './useSettings'

/** Sets the browser tab title: "Leather Straps · Watch Strap Co." */
export function useDocumentTitle(title) {
  const { storeName } = useSettings()
  useEffect(() => {
    document.title = title ? `${title} · ${storeName}` : storeName
  }, [title, storeName])
}
