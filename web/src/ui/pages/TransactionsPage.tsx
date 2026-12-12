import { hasUnresolvedDirection, effectiveDirection, effectiveCurrencyForDirection, effectiveAmountForDirection } from '../../core/direction'
import { transactionDisplayDescription, matchesTransactionDescription } from '../../core/descriptionNormalizer'
import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppStore'
import { applyFilters, DEFAULT_FILTERS, type Filters } from '../../core/analytics'
import { formatMinor } from '../../core/money'
import { bankName, type BankId, type Transaction } from '../../core/types'
import { downloadCsv, downloadXlsx } from '../../export/tabular'
import { Badge, DemoBadge, EmptyState, ReviewStatusBadge, DirectionBadge } from '../components/ui'

type SortKey = 'transactionDate' | 'postingDate' | 'description' | 'settlementAmountMinor' | 'direction'
type SortDir = 'asc' | 'desc'

const PAGE_SIZE = 50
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
  const { visibleTransactions, state } = useApp()
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [search, setSearch] = useState('')
  const [directionFilter, setDirectionFilter] = useState<string>('')
  const [sortKey, setSortKey] = useState<SortKey>('transactionDate')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [page, setPage] = useState(0)

  const banks = useMemo(() => [...new Set(visibleTransactions.map(tx => tx.bank))], [visibleTransactions])
  const cards = useMemo(() => [...new Set(visibleTransactions.map(tx => tx.cardLast4))], [visibleTransactions])
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return applyFilters(visibleTransactions, filters).filter((tx) => {
      if (directionFilter && ((hasUnresolvedDirection(tx) && tx.directionEvidence?.kind !== 'bank') || effectiveDirection(tx) !== directionFilter)) return false
      if (!needle) return true
      return (
        matchesTransactionDescription(tx, needle) ||
        tx.cardLast4.includes(needle) ||
        bankName(tx.bank).includes(needle)
      )
    })
  }, [visibleTransactions, filters, search, directionFilter])
  const rows = useMemo(() => sortTransactions(filtered, sortKey, sortDir), [filtered, sortKey, sortDir])

  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))

  const toggleSort = (key: SortKey): void => {
    if (key === sortKey) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('asc')
    }
    setPage(0)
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
            共 {rows.length} 笔{state.demoMode ? '（演示数据）' : ''}，保留来源文件与原始片段以便追溯。
          </p>
        </div>
        <div className="kr-actions">
          <button className="kr-button" type="button" data-testid="export-csv" onClick={() => downloadCsv('交易明细.csv', rows)}>
            导出 CSV
          </button>
          <button className="kr-button" type="button" data-testid="export-xlsx" onClick={() => void downloadXlsx('交易明细.xlsx', rows)}>
            导出 Excel
          </button>
        </div>
      </div>

      <div className="kr-panel">
        <div className="card-pad kr-actions transaction-filters">
          <input
            className="kr-input grow-input"
            aria-label="搜索交易"
            placeholder="搜索交易描述、原文、卡尾号"
            value={search}
            data-testid="transaction-search"
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(0)
            }}
          />
          <select
            className="kr-select"
            aria-label="借贷方向筛选"
            value={directionFilter}
            onChange={(event) => {
              setDirectionFilter(event.target.value)
              setPage(0)
            }}
          >
            <option value="">全部方向</option>
            <option value="debit">借记</option>
            <option value="credit">贷记</option>
          </select>
          <select
            className="kr-select"
            aria-label="银行筛选"
            value={filters.banks[0] ?? ''}
            onChange={(event) => setFilters((prev) => ({ ...prev, banks: event.target.value ? [event.target.value as BankId] : [] }))}
          >
            <option value="">全部银行</option>
            {banks.map((bank) => (
              <option key={bank} value={bank}>
                {bankName(bank)}
              </option>
            ))}
          </select>
          <select
            className="kr-select"
            aria-label="卡片筛选"
            value={filters.cards[0] ?? ''}
            onChange={(event) => setFilters((prev) => ({ ...prev, cards: event.target.value ? [event.target.value] : [] }))}
          >
            <option value="">全部卡片</option>
            {cards.map((card) => (
              <option key={card} value={card}>
                尾号 {card}
              </option>
            ))}
          </select>
          <label className="kr-field">
            <span className="kr-label">起始日期</span>
            <input className="kr-input" type="date" value={filters.from ?? ''}
              onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value || null }))} />
          </label>
          <label className="kr-field">
            <span className="kr-label">结束日期</span>
            <input className="kr-input" type="date" value={filters.to ?? ''}
              onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value || null }))} />
          </label>
        </div>
      </div>

      <div className="kr-panel">
        {pageRows.length === 0 ? (
          <EmptyState title="没有符合条件的交易" hint="调整筛选条件或导入账单后再试。" />
        ) : (
          <div className="kr-table-wrap" role="region" aria-label="交易明细" tabIndex={0}>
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
                    <td className="wrap-text" title={`${transactionDisplayDescription(tx)}｜原始：${tx.rawDescription}`}>
                      {transactionDisplayDescription(tx)}
                    </td>
                    <td className="nowrap kr-caption">{tx.settlementCurrency}</td>
                    <td className="kr-number">
                      {formatMinor(effectiveAmountForDirection(tx) ?? tx.settlementAmountMinor, effectiveCurrencyForDirection(tx))}
                      {tx.directionResolution ? <small className="kr-caption amount-note">原始：{formatMinor(tx.settlementAmountMinor, tx.settlementCurrency)}</small>
                        : effectiveAmountForDirection(tx) === null ? <small className="kr-caption amount-note">方向待解决，未计入统计</small> : null}
                    </td>
                    <td className="nowrap">
                      {hasUnresolvedDirection(tx) && tx.directionEvidence?.kind !== 'bank' ? '待选择' : <DirectionBadge direction={effectiveDirection(tx)} />}
                    </td>
                    <td className="nowrap">
                      <ReviewStatusBadge status={tx.reviewStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <nav className="kr-pagination" aria-label="交易明细分页">
          <span>
            第 {page + 1} / {pageCount} 页 · 共 {rows.length} 笔
          </span>
          <div className="kr-actions">
            <button className="kr-button" data-size="compact" type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
              上一页
            </button>
            <button className="kr-button" data-size="compact" type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)}>
              下一页
            </button>
          </div>
        </nav>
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
