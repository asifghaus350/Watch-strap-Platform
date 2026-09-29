import { Button } from '../../components/common/ui'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export default function NotFoundPage({ title = 'Page not found' }) {
  useDocumentTitle(title)

  return (
    <div className="container-page flex flex-col items-center py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">404</p>
      <h1 className="mt-3 text-4xl">{title}</h1>
      <p className="mt-3 max-w-md text-ink-soft">The link may be old, or the page has moved.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button to="/shop">Shop all straps</Button>
        <Button to="/find-my-strap" variant="outline">
          Find my strap
        </Button>
      </div>
    </div>
  )
}
