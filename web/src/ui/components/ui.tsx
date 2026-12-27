import type { ReactNode } from 'react'
import { canAcknowledgeStatement } from '../../core/statementState'
import { formatMinor } from '../../core/money'
import {
  REVIEW_FLAG_LABELS,
  type Direction,
  type ReconciliationCheck,
  type ReviewFlag,
  type ReviewStatus,
  type Statement,
} from '../../core/types'

const BADGE_TONE = {
  ok: 'success',
  warn: 'warning',
  danger: 'error',
  info: 'info',
  pending: 'pending',
  muted: undefined,
  demo: undefined,
} as const

export function Badge({ tone, children }: { tone: keyof typeof BADGE_TONE; children: ReactNode }) {
  return <span className="kr-badge" data-tone={BADGE_TONE[tone]}>{children}</span>
}

export function Stat({
  label,
  value,
  hint,
  badge,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  badge?: ReactNode
}) {
  return (
    <div className="kr-panel kr-metric stat">
      <span className="kr-metric-label">
        {label}
        {badge}
      </span>
      <span className="kr-metric-value stat-value">{value}</span>
      {hint ? <span className="kr-caption">{hint}</span> : null}
    </div>
  )
}

export function Amount({ minor, currency = 'CNY' }: { minor: number; currency?: string }) {
  return (
    <span className="kr-number">
      {formatMinor(minor, currency)}
    </span>
  )
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="kr-empty empty">
      <h3 className="kr-card-title">{title}</h3>
      {hint ? <p className="kr-caption">{hint}</p> : null}
      {action}
    </div>
  )
}

export function DemoBadge() {
  return <Badge tone="demo">演示数据</Badge>
}

const REVIEW_TONE: Record<ReviewStatus, keyof typeof BADGE_TONE> = {
  ok: 'ok',
  pending: 'pending',
  confirmed: 'info',
  rejected: 'muted',
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const labels: Record<ReviewStatus, string> = {
    ok: '正常',
    pending: '待复核',
    confirmed: '已确认',
    rejected: '已排除',
  }
  return <Badge tone={REVIEW_TONE[status]}>{labels[status]}</Badge>
}

export function DirectionBadge({ direction }: { direction: Direction }) {
  return <Badge tone={direction === 'credit' ? 'ok' : 'muted'}>{direction === 'credit' ? '贷记' : '借记'}</Badge>
}

export function FlagList({ flags }: { flags: ReviewFlag[] }) {
  const activeFlags = flags.filter(flag => flag !== 'uncategorized')
  if (activeFlags.length === 0) return <span className="kr-caption">—</span>
  return (
    <div className="kr-actions">
      {activeFlags.map((flag) => (
        <Badge key={flag} tone={flag === 'suspected_duplicate' ? 'warn' : 'danger'}>
          {REVIEW_FLAG_LABELS[flag]}
        </Badge>
      ))}
    </div>
  )
}

const CHECK_TONE: Record<ReconciliationCheck['status'], 'ok' | 'warn' | 'danger' | 'muted'> = {
  passed: 'ok',
  mismatch: 'danger',
  missing: 'warn',
  skipped: 'muted',
}

const CHECK_LABEL: Record<ReconciliationCheck['status'], string> = {
  passed: '通过',
  mismatch: '存在差额',
  missing: '缺少信息',
  skipped: '未检查',
}

export function StatementStatusBadge({ statement }: { statement: Statement }) {
  if (statement.reconciliationAcknowledged && canAcknowledgeStatement(statement)) return <Badge tone="info">已确认无需对账</Badge>
  if (statement.status === 'reconciled') return <Badge tone="ok">对账通过</Badge>
  if (statement.status === 'imported') return <Badge tone="info">历史导入</Badge>
  if (statement.reconciliation.status === 'mismatch') return <Badge tone="danger">对账存在差额</Badge>
  return <Badge tone="warn">缺少汇总信息</Badge>
}

export function ReconciliationChecks({ statement }: { statement: Statement }) {
  return (
    <div className="check-list">
      {statement.reconciliation.checks.map((check) => (
        <div className="kr-check check" key={check.id}>
          <Badge tone={CHECK_TONE[check.status]}>{CHECK_LABEL[check.status]}</Badge>
          <div>
            <div>{check.label}</div>
            <div className="kr-caption">{check.detail}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function BarChart({
  data,
  formatValue,
  ariaLabel,
}: {
  data: Array<{ id: string; label: string; value: number; caption?: string; accessibleLabel?: string }>
  formatValue: (value: number) => string
  ariaLabel: string
}) {
  const max = Math.max(1, ...data.map((entry) => entry.value))
  return (
    <div className="kr-chart-scroll bar-chart-scroll" role="region" aria-label={ariaLabel} tabIndex={0}>
      <div className="kr-bar-chart">
        {data.map((entry) => (
          <div
            className="kr-bar-column bar-col"
            key={entry.id}
            data-testid="monthly-bar"
            data-chart-key={entry.id}
            role="group"
            aria-label={entry.accessibleLabel ?? `${entry.label}，${formatValue(entry.value)}`}
          >
            <span className="kr-caption kr-number">{formatValue(entry.value)}</span>
            <div className="kr-bar-stack">
              <div className="kr-bar" style={{ height: `${Math.max(2, (entry.value / max) * 100)}%` }} />
            </div>
            <span className="kr-caption kr-number">{entry.label}</span>
            {entry.caption ? <span className="kr-caption kr-number">{entry.caption}</span> : null}
          </div>
        ))}
      </div>
    </div>
  )
}

export function HorizontalBars({
  data,
  formatValue,
}: {
  data: Array<{ label: string; value: number; href?: string }>
  formatValue: (value: number) => string
}) {
  const max = Math.max(1, ...data.map((entry) => entry.value))
  if (data.length === 0) return <EmptyState title="暂无数据" />
  return (
    <div>
      {data.map((entry) => (
        <div className="kr-horizontal-bar hbar" key={entry.label} data-label={entry.label} data-value={entry.value}>
          <span className="kr-caption hbar-label">{entry.href ? <a href={entry.href}>{entry.label}</a> : entry.label}</span>
          <span className="kr-bar-track">
            <span className="kr-bar" style={{ width: `${Math.max(2, (entry.value / max) * 100)}%` }} />
          </span>
          <span className="kr-caption kr-number kr-horizontal-bar-value">{formatValue(entry.value)}</span>
        </div>
      ))}
    </div>
  )
}

export function TableRegion({ label, children }: { label: string; children: ReactNode }) {
  return <div className="kr-table-wrap" role="region" aria-label={label} tabIndex={0}>{children}</div>
}
