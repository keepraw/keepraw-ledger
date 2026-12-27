import { bankName, type BankId } from '../../core/types'
import type { Filters } from '../../core/analytics'

export function LedgerFilters({ banks, cards, filters, onChange, prefix = '' }: {
  banks: BankId[]
  cards: string[]
  filters: Filters
  onChange: (filters: Filters) => void
  prefix?: string
}) {
  return <>
    <select className="kr-select" aria-label={`${prefix}银行筛选`} value={filters.banks[0] ?? ''}
      onChange={event => onChange({ ...filters, banks: event.target.value ? [event.target.value as BankId] : [] })}>
      <option value="">全部银行</option>
      {banks.map(bank => <option key={bank} value={bank}>{bankName(bank)}</option>)}
    </select>
    <select className="kr-select" aria-label={`${prefix}卡片筛选`} value={filters.cards[0] ?? ''}
      onChange={event => onChange({ ...filters, cards: event.target.value ? [event.target.value] : [] })}>
      <option value="">全部卡片</option>
      {cards.map(card => <option key={card} value={card}>尾号 {card}</option>)}
    </select>
  </>
}
