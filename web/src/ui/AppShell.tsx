import { useEffect, useLayoutEffect } from 'react'
import { statementNeedsReview } from '../core/statementState'
import { useApp } from '../app/AppStore'
import { pageTitle, useHashPage, type Page } from './router'
import { Badge, DemoBadge } from './components/ui'
import lockupLight from '../keepraw/logo/svg/keepraw-lockup-light.svg?no-inline'
import lockupDark from '../keepraw/logo/svg/keepraw-lockup-dark.svg?no-inline'
import markLight from '../keepraw/logo/svg/keepraw-mark.svg?no-inline'
import markDark from '../keepraw/logo/svg/keepraw-mark-on-dark.svg?no-inline'
import { DashboardPage } from './pages/DashboardPage'
import { DataQualityPage } from './pages/DataQualityPage'
import { ImportPage } from './pages/ImportPage'
import { ReconciliationPage } from './pages/ReconciliationPage'
import { ReviewPage } from './pages/ReviewPage'
import { SettingsPage } from './pages/SettingsPage'
import { TransactionsPage } from './pages/TransactionsPage'

const NAV: Array<{ page: Page; label: string }> = [
  { page: 'dashboard', label: '资金流向总览' },
  { page: 'quality', label: '数据质量' },
  { page: 'reconciliation', label: '账单核验' },
  { page: 'import', label: '账单导入' },
  { page: 'transactions', label: '交易明细' },
  { page: 'review', label: '人工复核' },
  { page: 'settings', label: '数据与设置' },
]

export function AppShell() {
  const [page, navigate] = useHashPage()
  const { state, visibleStatements } = useApp()

  useEffect(() => {
    document.title = `${pageTitle(page)} · Keepraw-Ledger`
  }, [page])

  const { theme } = state.settings
  useLayoutEffect(() => {
    if (!state.ready) return

    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    const apply = (): void => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      root.dataset.theme = resolved
      if (favicon) favicon.href = resolved === 'dark' ? markDark : markLight
    }
    apply()
    try {
      localStorage.setItem('keepraw-ledger-theme', theme)
    } catch {
      // IndexedDB remains the source of the preference if the early cache is unavailable.
    }
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [state.ready, theme])

  const pending = visibleStatements.filter(statementNeedsReview).length

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header-inner">
          <a className="kr-brand" href="#/dashboard" aria-label="Keepraw-Ledger 首页">
            <img className="kr-lockup" src={lockupLight} alt="" />
            <img className="kr-lockup kr-lockup-dark" src={lockupDark} alt="" />
            <span>Ledger</span>
          </a>
          <nav className="kr-nav" aria-label="主导航">
            {NAV.map((item) => (
              <a
                key={item.page}
                href={`#/${item.page}`}
                aria-current={page === item.page ? 'page' : undefined}
                data-testid={`nav-${item.page}`}
                onClick={(event) => {
                  event.preventDefault()
                  navigate(item.page)
                }}
              >
                {item.label}
                {item.page === 'review' && pending > 0 ? <Badge tone="warn">{pending}</Badge> : null}
              </a>
            ))}
          </nav>
          <div className="header-actions">
            {state.demoMode ? <DemoBadge /> : <Badge tone="info">本地数据</Badge>}
          </div>
        </div>
      </header>

      <main className="app-main">
        {state.demoMode ? (
          <div className="kr-alert notice-warn" data-tone="warning">
            <DemoBadge />
            <div>
              <strong>演示模式已开启，当前页面全部为虚构数据</strong>
              <p>
                为避免与真实账户混淆，演示模式下真实账单被完全隐藏，并且禁止导入。到「数据与设置」页可随时关闭。
              </p>
            </div>
          </div>
        ) : null}

        {!state.ready ? (
          <div className="kr-panel card-pad">
            <span className="kr-loading" role="status">正在读取本地数据…</span>
          </div>
        ) : (
          <PageBody page={page} />
        )}
      </main>

      <footer className="app-footer">
        所有账单与交易数据仅保存在本机浏览器中。清理浏览器数据会导致数据丢失，请定期导出备份。
      </footer>
    </div>
  )
}

function PageBody({ page }: { page: Page }) {
  switch (page) {
    case 'dashboard':
      return <DashboardPage />
    case 'quality':
      return <DataQualityPage />
    case 'reconciliation':
      return <ReconciliationPage />
    case 'import':
      return <ImportPage />
    case 'transactions':
      return <TransactionsPage />
    case 'review':
      return <ReviewPage />
    case 'settings':
      return <SettingsPage />
    default:
      return null
  }
}
