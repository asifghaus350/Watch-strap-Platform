import { useSyncExternalStore } from 'react'

import Icon from '../common/Icon'

const subscribe = (listener) => {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

/** A strip under the header while the device has no connection. */
export default function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  )
  if (online) return null

  return (
    <div role="status" className="bg-ink px-4 py-2 text-center text-sm text-paper">
      <Icon name="alert" className="mr-1.5 inline size-4 align-[-3px]" />
      You are offline. Prices and stock will update when you are back online.
    </div>
  )
}
