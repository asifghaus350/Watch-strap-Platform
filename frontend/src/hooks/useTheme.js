import { useSyncExternalStore } from 'react'

import { setChoice, snapshot, subscribe } from '../theme/theme'

/** { choice: 'light' | 'dark' | 'system', theme: 'light' | 'dark', setChoice } */
export function useTheme() {
  const [choice, theme] = useSyncExternalStore(subscribe, snapshot, () => 'system:light').split(':')
  return { choice, theme, setChoice }
}
