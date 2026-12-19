import { useCallback, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'medplatf-theme'

function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** index.html applies the saved or system theme before first paint, so there is no flash. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current)

  const toggle = useCallback(() => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Private windows can refuse storage. The theme still applies for this visit.
    }
    setTheme(next)
  }, [])

  return { theme, toggle }
}
