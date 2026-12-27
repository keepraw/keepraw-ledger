import { useEffect, useState } from 'react'

const PAGES = ['dashboard', 'quality', 'reconciliation', 'import', 'transactions', 'review', 'settings'] as const
export type Page = (typeof PAGES)[number]

function readHash(hash: string): Page {
  const raw = hash.replace(/^#\/?/, '').split('?')[0] ?? ''
  return (PAGES as readonly string[]).includes(raw) ? (raw as Page) : 'dashboard'
}

export function useHashPage() {
  // Filters replace the current history entry without emitting hashchange.
  // A later navigation back to the same route must still reset local state.
  const [route, setRoute] = useState(() => ({ page: readHash(window.location.hash), navigation: 0 }))
  useEffect(() => {
    const onChange = () => {
      const page = readHash(window.location.hash)
      setRoute(previous => ({ page, navigation: previous.navigation + 1 }))
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export function pageHref(page: Page, values: Record<string, string | null | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  return `#/${page}${params.size ? '?' + params.toString() : ''}`
}

export function pageParams() {
  return new URLSearchParams(window.location.hash.split('?')[1])
}

export function pageTitle(page: Page): string {
  switch (page) {
    case 'dashboard':
      return '资金流向总览'
    case 'quality':
      return '数据质量'
    case 'reconciliation':
      return '账单核验'
    case 'import':
      return '账单导入'
    case 'transactions':
      return '交易明细'
    case 'review':
      return '人工复核'
    case 'settings':
      return '数据与设置'
    default:
      return ''
  }
}