import { Link } from 'react-router-dom'

/** In development the API returns the emailed link: show it, since no email is sent. */
export default function DevLink({ url }) {
  if (!url) return null
  const path = new URL(url).pathname + new URL(url).search
  return (
    <p className="rounded-lg bg-sand px-4 py-3 text-xs text-ink-soft">
      Test mode, no email is sent.{' '}
      <Link to={path} className="font-medium text-ink underline underline-offset-2">
        Open the emailed link
      </Link>
    </p>
  )
}
