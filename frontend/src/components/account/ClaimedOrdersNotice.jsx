import { Link } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import Icon from '../common/Icon'

/**
 * Says so when orders placed as a guest with this account's email were just
 * moved into the account (D44: at sign-in or email verification).
 */
export default function ClaimedOrdersNotice() {
  const { claimedOrders, setClaimedOrders } = useAuth()
  if (!claimedOrders) return null

  return (
    <div role="status" className="border-b border-line bg-forest-soft text-sm text-forest">
      <div className="container-page flex items-center gap-3 py-3">
        <Icon name="box" className="size-5 shrink-0" />
        <p className="min-w-0 flex-1">
          We added {claimedOrders === 1 ? 'the order' : `${claimedOrders} orders`} you placed as a guest with this email to your account.{' '}
          <Link to="/account/orders" onClick={() => setClaimedOrders(0)} className="font-medium underline underline-offset-2">
            See my orders
          </Link>
        </p>
        <button type="button" onClick={() => setClaimedOrders(0)} className="rounded-full p-1.5 hover:bg-white/50" aria-label="Close">
          <Icon name="close" className="size-4" />
        </button>
      </div>
    </div>
  )
}
