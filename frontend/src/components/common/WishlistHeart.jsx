import { useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useWishlist } from '../../hooks/useWishlist'
import Icon from './Icon'

/**
 * The heart on a strap or watch card: saves it to (or takes it out of) the
 * wishlist. Signed-out shoppers go to sign in and come back here.
 */
export default function WishlistHeart({ item }) {
  const { isAuthenticated } = useAuth()
  const wishlist = useWishlist()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const saved = wishlist.isSaved(item._id)

  const onClick = async (event) => {
    event.preventDefault()
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } })
      return
    }
    try {
      await wishlist.toggle(item._id)
      toast.show(saved ? `${item.name} removed from wishlist` : `${item.name} saved to wishlist`, saved ? undefined : { action: { label: 'View', to: '/account/wishlist' } })
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={wishlist.isToggling}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${item.name} from wishlist` : `Save ${item.name} to wishlist`}
      title={saved ? 'Saved to wishlist' : 'Save to wishlist'}
      className="relative z-10 flex size-9 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm ring-1 ring-ink/10 transition hover:bg-surface dark:ring-white/40"
    >
      <Icon name="heart" className={`size-4 ${saved ? 'fill-current text-sale' : ''}`} />
    </button>
  )
}
