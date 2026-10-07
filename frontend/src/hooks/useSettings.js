import { useQuery } from '@tanstack/react-query'

import { settingsApi } from '../api/endpoints'
import { DEFAULT_SETTINGS } from '../config/site'
import { formatPrice } from '../utils/format'

/**
 * The store's settings (name, contact, announcement bar, shipping rules,
 * homepage sections). Until the API answers, or if it cannot, the
 * defaults are used so the header and footer never render empty.
 */
export function useSettings() {
  const { data } = useQuery({
    queryKey: ['settings'],
    queryFn: () => settingsApi.get().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  })
  return data ?? DEFAULT_SETTINGS
}

/** Announcement text with `{freeShipping}` filled in, e.g. "₹1,999". */
export const fillAnnouncement = (message, settings) =>
  message.replaceAll('{freeShipping}', formatPrice(settings.freeShippingThreshold))
