import { Component, lazy, Suspense, useEffect, useLayoutEffect, type ReactNode } from 'react'
import { statementNeedsReview } from '../core/statementState'
import { useApp } from '../app/AppStore'
import { pageTitle, useHashPage, type Page } from './router'
import { Badge, DemoBadge } from './components/ui'
import lockupLight from '../keepraw/logo/svg/keepraw-lockup-light.svg?no-inline'
import lockupDark from '../keepraw/logo/svg/keepraw-lockup-dark.svg?no-inline'
import markLight from '../keepraw/logo/svg/keepraw-mark.svg?no-inline'
import markDark from '../keepraw/logo/svg/keepraw-mark-on-dark.svg?no-inline'
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(module => ({ default: module.DashboardPage })))
const DataQualityPage = lazy(() => import('./pages/DataQualityPage').then(module => ({ default: module.DataQualityPage })))
const ImportPage = lazy(() => import('./pages/ImportPage').then(module => ({ default: module.ImportPage })))
const ReconciliationPage = lazy(() => import('./pages/ReconciliationPage').then(module => ({ default: module.ReconciliationPage })))
const ReviewPage = lazy(() => import('./pages/ReviewPage').then(module => ({ default: module.ReviewPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })))
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then(module => ({ default: module.TransactionsPage })))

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
  const { page, navigation } = useHashPage()
  const { state, visibleStatements } = useApp()

  useEffect(() => {
    document.title = `${pageTitle(page)} · Keepraw-Ledger`
  }, [page])

  const { theme } = state.settings
  useLayoutEffect(() => {
    if (!state.ready && !state.startupFailed) return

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
  }, [state.ready, state.startupFailed, theme])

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
              <strong>演示模式已开启，交易与统计使用虚构数据</strong>
              <p>
                演示模式禁止导入账单。JSON 和 ZIP 备份和恢复仍操作本机真实账本。
              </p>
              {page !== 'settings' && <a href="#/settings">前往设置关闭演示模式</a>}
            </div>
          </div>
        ) : null}

        {state.startupFailed ? (
          <section className="kr-alert stack" data-tone="error" role="alert">
            <h1 className="kr-section-heading">无法读取本机账本</h1>
            <p>请检查浏览器是否允许本站使用本地存储，并关闭其他正在升级账本的标签页。请勿清除浏览器数据。</p>
            <div><button type="button" className="kr-button" onClick={() => window.location.reload()}>重新加载</button></div>
          </section>
        ) : !state.ready ? (
          <div className="kr-panel card-pad">
            <span className="kr-loading" role="status">正在读取本地数据…</span>
          </div>
        ) : (
          <PageBoundary key={navigation}>
            <Suspense fallback={<span className="kr-loading" role="status">正在加载页面…</span>}>
              <PageBody key={page === 'settings' ? page : String(state.demoMode)} page={page} />
            </Suspense>
          </PageBoundary>
        )}
      </main>

      <footer className="app-footer">
        所有账单与交易数据仅保存在本机浏览器中。清理浏览器数据会导致数据丢失，请定期导出备份。
      </footer>
    </div>
  )
}

class PageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <section className="kr-alert stack" data-tone="error" role="alert">
      <h1 className="kr-section-heading">页面加载失败</h1>
      <p>请检查网络连接后重新加载，或从主导航打开其他页面。</p>
      <div><button type="button" className="kr-button" onClick={() => window.location.reload()}>重新加载</button></div>
    </section>
  }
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
