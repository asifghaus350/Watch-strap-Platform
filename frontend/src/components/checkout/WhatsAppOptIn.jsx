import Icon from '../common/Icon'
import { formatPhone } from '../../utils/format'

/**
 * "Send order updates on WhatsApp" at checkout. Updates go to the delivery
 * address's mobile number; the box starts from the customer's last choice.
 */
export default function WhatsAppOptIn({ checked, onChange, phone }) {
  return (
    <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-lg border border-line p-4">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-ink" />
      <span className="text-sm">
        <span className="flex items-center gap-1.5 font-medium">
          <Icon name="whatsapp" className="size-4 text-success" />
          Send order updates on WhatsApp
        </span>
        <span className="mt-0.5 block text-ink-soft">
          When it is placed, shipped and delivered, to {phone ? formatPhone(phone) : 'the mobile number of your delivery address'}. You can stop them any time.
        </span>
      </span>
    </label>
  )
}
