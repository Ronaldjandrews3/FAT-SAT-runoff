import { useEffect, useRef, useState } from 'react'

export type ThemeChoice = 'system' | 'light' | 'dark'
const KEY = 'cell-runoff:theme'

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function useTheme(): [ThemeChoice, (t: ThemeChoice) => void] {
  const [theme, setTheme] = useState<ThemeChoice>(read)
  const first = useRef(true)
  useEffect(() => {
    // On first load with no saved choice, leave the page alone so a host that embeds the app keeps its theme.
    if (first.current) {
      first.current = false
      if (theme === 'system') return
    }
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    try {
      if (theme === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, theme)
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }, [theme])
  return [theme, setTheme]
}
