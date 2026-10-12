import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import Icon from '../common/Icon'

/** "Install the app" in the footer, when the browser allows it. */
export default function InstallApp() {
  const { canInstall, iosHint, install } = useInstallPrompt()

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-full border border-sand/30 px-4 py-2 text-sm text-sand transition hover:border-sand hover:text-white"
      >
        <Icon name="phone" className="size-4" />
        Install the app
      </button>
    )
  }
  if (iosHint) {
    return <p className="text-xs text-sand/70">Get the app: tap Share, then “Add to Home Screen”.</p>
  }
  return null
}
