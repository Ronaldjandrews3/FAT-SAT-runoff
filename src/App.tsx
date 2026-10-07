import { ChevronRight, Monitor, Moon, Sun } from 'lucide-react'
import { useStore } from './store/store'
import { navigate, useRoute } from './router'
import { useTheme, type ThemeChoice } from './theme'
import { BrandMark, KindBadge, Toasts } from './components/ui'
import { Dashboard } from './views/Dashboard'
import { NewRunoff } from './views/NewRunoff'
import { Workspace } from './views/Workspace'

const NEXT_THEME: Record<ThemeChoice, ThemeChoice> = { system: 'light', light: 'dark', dark: 'system' }
const THEME_LABEL: Record<ThemeChoice, string> = { system: 'Theme: system', light: 'Theme: light', dark: 'Theme: dark' }

export function App() {
  const route = useRoute()
  const hydrated = useStore((s) => s.hydrated)
  const storageOk = useStore((s) => s.storageOk)
  const current = useStore((s) => (route.name === 'runoff' ? s.runoffs.find((r) => r.id === route.id) : undefined))
  const [theme, setTheme] = useTheme()
  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor

  return (
    <>
      <header className="app-header">
        <div className={`app-header-inner${current || route.name === 'new' ? ' has-crumb' : ''}`}>
          <button className="brand" onClick={() => navigate('/')} aria-label="Cell Runoff home">
            <BrandMark />
            <span className="brand-name">Cell Runoff</span>
          </button>
          {current && (
            <div className="crumb">
              <ChevronRight size={16} />
              <KindBadge kind={current.kind} />
              <span className="crumb-text">{current.cell.cellName}</span>
            </div>
          )}
          {route.name === 'new' && (
            <div className="crumb">
              <ChevronRight size={16} />
              <span className="crumb-text">New runoff</span>
            </div>
          )}
          <span className="spacer" />
          <button className="btn btn-ghost btn-icon" onClick={() => setTheme(NEXT_THEME[theme])} aria-label={THEME_LABEL[theme]} title={THEME_LABEL[theme]}>
            <ThemeIcon />
          </button>
        </div>
      </header>
      {hydrated && !storageOk && (
        <div className="storage-note" role="alert">
          This device is not saving changes right now: storage is blocked or full. Keep this tab open and export your runoffs to keep your work.
        </div>
      )}
      <main className="page">
        {!hydrated ? null : route.name === 'new' ? <NewRunoff initialKind={route.kind} /> : route.name === 'runoff' ? <Workspace id={route.id} tab={route.tab} focus={route.focus} /> : <Dashboard />}
      </main>
      <Toasts />
    </>
  )
}
