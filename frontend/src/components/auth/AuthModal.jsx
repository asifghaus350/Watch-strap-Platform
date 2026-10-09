import { Link, useLocation } from 'react-router-dom'

import { useToast } from '../../context/ToastContext'
import { useSettings } from '../../hooks/useSettings'
import { Modal } from '../common/Modal'
import GoogleSignIn from './GoogleSignIn'
import PhoneLogin from './PhoneLogin'

/** The quick sign-in dialog opened from the header's account menu. */
export default function AuthModal({ open, onClose }) {
  const toast = useToast()
  const location = useLocation()
  const { storeName } = useSettings()
  const here = `${location.pathname}${location.search}`

  const signedIn = (user, created) => {
    onClose()
    toast.show(created ? `Welcome to ${storeName}, ${user.name}` : `Welcome back, ${user.name}`)
  }

  return (
    <Modal open={open} onClose={onClose} title="Login or sign up" size="sm">
      <p className="mb-5 text-sm text-ink-soft">Use your mobile number. We will send you a one-time code, no password needed.</p>
      <PhoneLogin idPrefix="modal-otp" onSignedIn={signedIn} />
      <GoogleSignIn onSignedIn={signedIn} />
      <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
      <p className="text-center text-sm text-ink-soft">
        <Link to="/login" state={{ from: here }} onClick={onClose} className="font-medium text-ink underline underline-offset-2">
          Sign in with email
        </Link>
        {' · '}
        <Link to="/register" state={{ from: here }} onClick={onClose} className="font-medium text-ink underline underline-offset-2">
          Create account with email
        </Link>
      </p>
    </Modal>
  )
}
