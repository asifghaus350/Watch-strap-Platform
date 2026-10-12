import { useTheme } from '../../hooks/useTheme'
import Icon from '../common/Icon'

/** Header button: switches between light and dark (the first visit follows the device). */
export function ThemeToggle({ className = '' }) {
  const { theme, setChoice } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'

  return (
    <button
      type="button"
      onClick={() => setChoice(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={`flex size-10 items-center justify-center rounded-full transition hover:bg-sand ${className}`}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="size-5" />
    </button>
  )
}

const OPTIONS = [
  ['system', 'Same as device'],
  ['light', 'Light'],
  ['dark', 'Dark'],
]

/** Footer choice, including "Same as device". */
export function ThemeSelect() {
  const { choice, setChoice } = useTheme()
  return (
    <label className="flex items-center gap-2">
      <span>Theme</span>
      <select
        value={choice}
        onChange={(event) => setChoice(event.target.value)}
        className="h-8 rounded-full border border-white/20 bg-transparent pl-3 text-xs text-sand focus:border-white focus:outline-none [&>option]:text-ink"
      >
        {OPTIONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
