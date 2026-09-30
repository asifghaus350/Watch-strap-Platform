import { Link } from 'react-router-dom'

import Icon from '../../components/common/Icon'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import PageHeader from '../components/PageHeader'

/** Holds the place of an admin screen that is still being built. */
export default function ComingSoonPage({ screen }) {
  useDocumentTitle(`${screen.label} · Admin`)

  return (
    <div>
      <PageHeader title={screen.label} />
      <div className="rounded-card border border-dashed border-line bg-surface px-6 py-14 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-sand">
          <Icon name={screen.icon} />
        </span>
        <h2 className="mt-4 text-xl">This screen is on its way</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          {screen.label} arrives in part {screen.part} of the admin back office. Until then the same actions are
          available through the API (see the Postman collection).
        </p>
        <Link to="/admin" className="mt-6 inline-block text-sm font-medium underline underline-offset-2">
          Back to the dashboard
        </Link>
      </div>
    </div>
  )
}
