import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { orderApi } from '../../api/endpoints'
import { useToast } from '../../context/ToastContext'
import { useSettings } from '../../hooks/useSettings'
import { formatPhone } from '../../utils/format'
import { WHATSAPP_EVENT, formatDateTime } from '../../utils/orders'
import Icon from '../common/Icon'
import { Button } from '../common/ui'

const FINISHED = ['delivered', 'cancelled', 'returned']

/** On the customer's order page: where updates go, what was sent, and a switch. */
export default function WhatsAppUpdates({ order }) {
  const settings = useSettings()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const phone = order.whatsapp?.phone
  const sent = (order.whatsappUpdates ?? []).filter((update) => ['sent', 'logged'].includes(update.status))

  // Nothing to show: the store does not send them, or the order is over and none were asked for.
  if (!settings.features?.whatsappUpdates && !phone) return null
  if (!phone && FINISHED.includes(order.orderStatus)) return null

  const toggle = async () => {
    setBusy(true)
    try {
      const { data, message } = await orderApi.setWhatsApp(order._id, !phone)
      queryClient.setQueryData(['order', order._id], data)
      toast.show(message)
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-card border border-line bg-surface p-5 sm:p-6" aria-labelledby="whatsapp-updates">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="whatsapp-updates" className="flex items-center gap-2 font-sans text-base font-semibold">
            <Icon name="whatsapp" className="size-5 text-success" />
            WhatsApp updates
          </h3>
          <p className="mt-1 text-sm text-ink-soft">
            {phone ? `Sending to ${formatPhone(phone)}.` : 'Off for this order.'}
          </p>
        </div>
        {FINISHED.includes(order.orderStatus) ? null : (
          <Button size="sm" variant="outline" loading={busy} onClick={toggle}>
            {phone ? 'Stop updates' : 'Get updates'}
          </Button>
        )}
      </div>
      {sent.length ? (
        <ul className="mt-4 space-y-1.5 text-sm" aria-label="Updates sent">
          {sent.map((update) => (
            <li key={update._id} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <Icon name="check" className="size-4 text-success" />
                {WHATSAPP_EVENT[update.event]}
              </span>
              <span className="text-xs text-muted">{formatDateTime(update.sentAt || update.createdAt)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
