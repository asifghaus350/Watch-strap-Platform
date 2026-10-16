import Icon from '../common/Icon'

/**
 * The courier and tracking number of a shipped order (D43), with a link to
 * the courier's tracking page when there is one. Nothing before shipping.
 */
export default function ParcelInfo({ shipment, className = '' }) {
  if (!shipment?.awb && !shipment?.courier) return null

  return (
    <section aria-label="Parcel" className={`rounded-card border border-line bg-surface p-5 sm:p-6 ${className}`}>
      <h3 className="flex items-center gap-2 font-sans text-base font-semibold">
        <Icon name="truck" className="size-5 text-cognac" />
        Your parcel
      </h3>
      <p className="mt-2 text-sm text-ink-soft">
        {[shipment.courier, shipment.awb ? `tracking number ${shipment.awb}` : null].filter(Boolean).join(', ')}
        {shipment.lastStatus ? ` · latest: ${shipment.lastStatus.toLowerCase()}` : ''}
      </p>
      {shipment.trackingUrl ? (
        <a
          href={shipment.trackingUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-ink/90"
        >
          Track your parcel
          <Icon name="external" className="size-4" />
        </a>
      ) : null}
    </section>
  )
}
