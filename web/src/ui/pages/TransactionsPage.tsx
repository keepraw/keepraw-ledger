import { LedgerFilters } from '../components/LedgerFilters'
import { Pagination, usePagination } from '../components/Pagination'
import { TransactionAmount, TransactionDescription, TransactionDirection } from '../components/TransactionDetails'
import { useAsyncAction, Feedback } from '../components/Actions'
import { pageHref, pageParams } from '../router'
import { isIsoDate } from '../../core/dates'
import { hasUnresolvedDirection, effectiveDirection, effectiveCurrencyForDirection, effectiveAmountForDirection, isPostedTransaction } from '../../core/direction'
import { transactionDisplayDescription, matchesTransactionDescription } from '../../core/descriptionNormalizer'
import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppStore'
import { applyFilters, filterByStatementTrust, DEFAULT_FILTERS, type Filters } from '../../core/analytics'
import { normalizeCurrencyCode } from '../../core/money'
import { bankName, type Transaction } from '../../core/types'
import { downloadCsv, downloadXlsx } from '../../export/tabular'
import { Badge, DemoBadge, EmptyState, ReviewStatusBadge, TableRegion } from '../components/ui'

type SortKey = 'transactionDate' | 'postingDate' | 'description' | 'settlementAmountMinor' | 'direction'
type SortDir = 'asc' | 'desc'

const collator = new Intl.Collator()
const compareDates = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0

/** Sort repeated text groups once, then apply the historical date tie within each. */
function sortRepeatedText(transactions: Transaction[], key: 'description' | 'direction', direction: number): Transaction[] | undefined {
  if (transactions.length < 256) return undefined
  const valueOf = (tx: Transaction) => key === 'description' ? transactionDisplayDescription(tx) : effectiveDirection(tx)
  const values = new Set(transactions.map(valueOf))
  // Mostly unique text cannot amortize a second sort. Keep its direct comparator.
  if (values.size > transactions.length / 4) return undefined
  const ordered = [...values].sort((left, right) => {
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1
    return collator.compare(left, right) * direction
  })
  for (let index = 1; index < ordered.length; index++) {
    const left = ordered[index - 1]!, right = ordered[index]!
    // Different strings may collate equally (e.g. composed/decomposed accents).
    // Their historical comparator has no date tie: retain its stable interleaving.
    if (left !== null && right !== null && collator.compare(left, right) === 0) return undefined
  }
  const groups = new Map(ordered.map(value => [value, [] as Transaction[]]))
  for (const tx of transactions) groups.get(valueOf(tx))!.push(tx)
  return ordered.flatMap(value => groups.get(value)!.sort((a, b) => compareDates(a.transactionDate ?? '', b.transactionDate ?? '')))
}

/** Same null placement, date tie-break and stable order as the historical list. */
export function sortTransactions(transactions: Transaction[], sortKey: SortKey, sortDir: SortDir): Transaction[] {
  const direction = sortDir === 'asc' ? 1 : -1
  const dateKey = sortKey === 'transactionDate' || sortKey === 'postingDate'
  if (sortKey === 'description' || sortKey === 'direction') {
    const repeated = sortRepeatedText(transactions, sortKey, direction)
    if (repeated) return repeated
  }
  return [...transactions].sort((a, b) => {
    const left = sortKey === 'description' ? transactionDisplayDescription(a) : sortKey === 'direction' ? effectiveDirection(a) : a[sortKey]
    const right = sortKey === 'description' ? transactionDisplayDescription(b) : sortKey === 'direction' ? effectiveDirection(b) : b[sortKey]
    if (left === null || right === null) {
      if (left === right) return compareDates(a.transactionDate ?? '', b.transactionDate ?? '')
      return left === null ? 1 : -1
    }
    // Currency groups stay in code order; only amounts within a group change direction.
    if (sortKey === 'settlementAmountMinor') {
      const currencyOrder = compareDates(effectiveCurrencyForDirection(a), effectiveCurrencyForDirection(b))
      if (currencyOrder) return currencyOrder
      const amountA = effectiveAmountForDirection(a) ?? a.settlementAmountMinor, amountB = effectiveAmountForDirection(b) ?? b.settlementAmountMinor
      const amountOrder = amountA < amountB ? -1 : amountA > amountB ? 1 : 0
      return amountOrder ? amountOrder * direction : compareDates(a.transactionDate ?? '', b.transactionDate ?? '')
    }
    if (left === right) return compareDates(a.transactionDate ?? '', b.transactionDate ?? '')
    return (dateKey ? compareDates(String(left), String(right)) : collator.compare(String(left), String(right))) * direction
  })
}

export function TransactionsPage() {
  const { visibleTransactions, visibleStatements, state } = useApp()
  const banks = useMemo(() => [...new Set(visibleTransactions.map(tx => tx.bank))], [visibleTransactions])
  const cards = useMemo(() => [...new Set(visibleTransactions.map(tx => tx.cardLast4))].filter(Boolean), [visibleTransactions])
  const [params, setParams] = useState(pageParams)
  const [search, setSearch] = useState('')
  const direction = params.get('direction')
  const directionFilter = direction === 'credit' || direction === 'debit' ? direction : ''
  const statement = params.get('statement')
  const scope = params.get('scope')
  const dashboard = scope === 'trusted' || scope === 'all'
  const filters = useMemo<Filters>(() => {
    const from = params.get('from'), to = params.get('to')
    return {
      ...DEFAULT_FILTERS, from: isIsoDate(from) ? from : null, to: isIsoDate(to) ? to : null,
      banks: banks.filter(bank => bank === params.get('bank')),
      cards: cards.filter(card => card === params.get('card')),
      includeUnreconciled: scope === 'all',
    }
  }, [params, banks, cards, scope])
  const update = (values: Record<string, string | null | undefined>, reset = false) => {
    const next = reset ? new URLSearchParams() : new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next)
    if (window.location.hash.startsWith('#/transactions')) {
      window.history.replaceState(null, '', pageHref('transactions', Object.fromEntries(next)))
    }
  }
  const exports = useAsyncAction()
  const [sortKey, setSortKey] = useState<SortKey>('transactionDate')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const base = useMemo(() => {
    if (!dashboard) return visibleTransactions
    return filterByStatementTrust(visibleTransactions, visibleStatements, filters.includeUnreconciled).transactions
      .filter(tx => isPostedTransaction(tx) && normalizeCurrencyCode(effectiveCurrencyForDirection(tx)) === 'CNY')
  }, [dashboard, filters.includeUnreconciled, visibleStatements, visibleTransactions])
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return applyFilters(base, filters).filter((tx) => {
      if (statement && tx.statementId !== statement) return false
      if (directionFilter && ((hasUnresolvedDirection(tx) && tx.directionEvidence?.kind !== 'bank') || effectiveDirection(tx) !== directionFilter)) return false
      if (!needle) return true
      return (
        matchesTransactionDescription(tx, needle) ||
        tx.cardLast4.includes(needle) ||
        bankName(tx.bank).includes(needle)
      )
    })
  }, [base, filters, search, directionFilter, statement])
  const rows = useMemo(() => sortTransactions(filtered, sortKey, sortDir), [filtered, sortKey, sortDir])

  const pagination = usePagination(rows.length, JSON.stringify([params.toString(), search, sortKey, sortDir]), 50)
  const pageRows = rows.slice(pagination.start, pagination.end)

  const toggleSort = (key: SortKey): void => {
    if (key === sortKey) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const arrow = (key: SortKey): string => (sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '')
  const sortHeader = (key: SortKey, label: string, numeric = false) => (
    <th scope="col" className={numeric ? 'kr-number' : undefined}
      aria-sort={sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button className="kr-button" type="button" data-size="compact" data-variant="tertiary" onClick={() => toggleSort(key)}>
        {label}{arrow(key)}
      </button>
    </th>
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="kr-page-title">交易明细</h1>
          <p>
            共 {rows.length} 笔{state.demoMode ? '（演示数据）' : ''}，点击交易描述查看原文、来源和备注。
          </p>
        </div>
        <div className="kr-actions">
          <button className="kr-button" type="button" data-testid="export-csv" disabled={exports.busy} onClick={() => void exports.run(async () => downloadCsv('交易明细.csv', rows))}>
            导出 CSV
          </button>
          <button className="kr-button" type="button" data-testid="export-xlsx" disabled={exports.busy} aria-busy={exports.busy} onClick={() => void exports.run(() => downloadXlsx('交易明细.xlsx', rows))}>
            导出 Excel
          </button>
        </div>
      </div>

      <Feedback action={exports} />
      <div className="kr-panel">
        <div className="card-pad kr-actions transaction-filters">
          {statement && <Badge tone="info">仅所选账单</Badge>}
          {dashboard && <Badge tone="info">总览口径 · 人民币已入账{filters.includeUnreconciled ? ' · 含待复核账单' : ' · 排除待复核账单'}</Badge>}
          <input
            className="kr-input grow-input"
            aria-label="搜索交易"
            placeholder="搜索交易描述、原文、卡尾号"
            value={search}
            data-testid="transaction-search"
            onChange={event => setSearch(event.target.value)}
          />
          <select className="kr-select" aria-label="借贷方向筛选" value={directionFilter}
            onChange={event => update({ direction: event.target.value })}>
            <option value="">全部方向</option>
            <option value="debit">借记</option>
            <option value="credit">贷记</option>
          </select>
          <LedgerFilters filters={filters} banks={banks} cards={cards}
            onChange={next => update({ bank: next.banks[0], card: next.cards[0] })} />
          <label className="kr-field">
            <span className="kr-label">起始日期</span>
            <input className="kr-input" type="date" value={filters.from ?? ''}
              onChange={(event) => update({ from: event.target.value })} />
          </label>
          <label className="kr-field">
            <span className="kr-label">结束日期</span>
            <input className="kr-input" type="date" value={filters.to ?? ''}
              onChange={(event) => update({ to: event.target.value })} />
          </label>
          <button className="kr-button" type="button" onClick={() => { setSearch(''); update({}, true) }}>重置筛选</button>
        </div>
      </div>

      <div className="kr-panel">
        {pageRows.length === 0 ? (
          <EmptyState title="没有符合条件的交易" hint="调整筛选条件或导入账单后再试。" />
        ) : (
          <TableRegion label="交易明细">
            <table className="kr-table" data-testid="transactions-table">
              <thead>
                <tr>
                  {sortHeader('transactionDate', '交易日', true)}
                  {sortHeader('postingDate', '入账日', true)}
                  <th scope="col">银行 / 卡</th>
                  {sortHeader('description', '交易描述')}
                  <th scope="col">币种</th>
                  {sortHeader('settlementAmountMinor', '金额', true)}
                  {sortHeader('direction', '方向')}
                  <th scope="col">复核</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((tx) => (
                  <tr key={tx.id}>
                    <td className="kr-number">{tx.transactionDate ?? '—'}</td>
                    <td className="kr-number kr-caption">{tx.postingDate ?? '—'}</td>
                    <td className="nowrap">
                      {bankName(tx.bank)} <span className="kr-caption">{tx.cardLast4}</span>
                      {tx.isDemo ? (
                        <>
                          {' '}
                          <DemoBadge />
                        </>
                      ) : null}
                    </td>
                    <td className="wrap-text"><TransactionDescription tx={tx} showOriginal /></td>
                    <td className="nowrap kr-caption">{effectiveCurrencyForDirection(tx)}</td>
                    <td className="kr-number"><TransactionAmount tx={tx} /></td>
                    <td className="nowrap"><TransactionDirection tx={tx} /></td>
                    <td className="nowrap">
                      <ReviewStatusBadge status={tx.reviewStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableRegion>
        )}
        <Pagination label="交易明细" pagination={pagination} />
      </div>

      <p className="kr-caption">
        金额排序：按结算币种代码固定分组，组内按金额数值升降序，不进行汇率换算。金额符号约定：借记为正，贷记为负。借贷方向来自银行账单的列或分区，不依赖商户名称关键字。
      </p>
    </>
  )
}

export function transactionSortKeyOf(tx: Transaction): string {
  return `${tx.bank}|${tx.cardLast4}|${tx.transactionDate}|${transactionDisplayDescription(tx)}`
}

export function statusBadgeFor(status: Transaction['reviewStatus']) {
  return status === 'pending' ? <Badge tone="warn">待复核</Badge> : <ReviewStatusBadge status={status} />
}
