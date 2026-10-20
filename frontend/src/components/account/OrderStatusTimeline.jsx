import Icon from '../common/Icon'
import { ORDER_STATUS, ORDER_STEPS, formatDateTime } from '../../utils/orders'

/**
 * The order's progress. A normal order shows the five steps from placed to
 * delivered; a cancelled or returned order shows what actually happened.
 */
const actorOf = (event) => {
  if (!event.by) return 'System'
  if (typeof event.by === 'object') return event.by.role === 'admin' ? `${event.by.name} (staff)` : event.by.name
  return null
}

/** `showActor` adds who made each change (admin view). */
export default function OrderStatusTimeline({ status, history, showActor = false }) {
  const reached = new Map(history.map((event) => [event.status, event]))
  const ended = status === 'cancelled' || status === 'returned'

  const steps = ended
    ? history.map((event) => event.status)
    : ORDER_STEPS

  const currentIndex = steps.indexOf(status)

  return (
    <ol className="relative space-y-6">
      {steps.map((step, index) => {
        const event = reached.get(step)
        const done = Boolean(event) && index <= currentIndex
        const isCurrent = index === currentIndex
        const isEnd = ended && isCurrent

        return (
          <li key={step} className="relative flex gap-4">
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={`absolute left-3.5 top-8 h-[calc(100%-0.5rem)] w-px ${
                  index < currentIndex ? 'bg-brand' : 'bg-line'
                }`}
              />
            ) : null}
            <span
              className={`relative flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${
                isEnd
                  ? 'border-sale bg-sale text-white'
                  : done
                    ? 'border-forest bg-brand text-white'
                    : 'border-line bg-surface text-muted'
              }`}
            >
              {isEnd ? (
                <Icon name="close" className="size-3.5" strokeWidth={2.5} />
              ) : done ? (
                <Icon name="check" className="size-3.5" strokeWidth={2.5} />
              ) : (
                <span className="size-1.5 rounded-full bg-current" />
              )}
            </span>
            <div className="min-w-0 pb-1">
              <p className={`text-sm font-medium ${done ? 'text-ink' : 'text-muted'}`}>
                {ORDER_STATUS[step].label}
                {isCurrent && !ended && step !== 'delivered' ? (
                  <span className="ml-2 text-xs font-normal text-cognac">Current</span>
                ) : null}
              </p>
              {event ? (
                <p className="text-xs text-muted">
                  {formatDateTime(event.at)}
                  {showActor && actorOf(event) ? ` · ${actorOf(event)}` : ''}
                </p>
              ) : null}
              {event?.note && event.note !== 'Order placed' ? <p className="mt-0.5 text-sm text-ink-soft">{event.note}</p> : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
