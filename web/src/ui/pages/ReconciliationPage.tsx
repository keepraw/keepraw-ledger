import { Pagination, usePagination } from '../components/Pagination'
import { pageHref } from '../router'
import { useMemo } from 'react'
import { useApp } from '../../app/AppStore'
import { formatMinor } from '../../core/money'
import { describeReconciliationStatus, reconcileManyStatements } from '../../core/reconciliation'
import { bankName } from '../../core/types'
import { Badge, EmptyState, Stat, TableRegion } from '../components/ui'

/**
 * Statement-level reconciliation overview (read-only).
 *
 * Shows, per statement: bank + cycle, transaction count, system-computed
 * total, bank total (when the parser provided one), difference and status
 * (通过 / 不匹配 / 信息不足). Never auto-fixes, never guesses missing data.
 * Grouping + reconciliation run once inside `useMemo` so opening the page
 * does not recompute per row.
 */
export function ReconciliationPage() {
  const { visibleStatements, visibleTransactions } = useApp()

  const results = useMemo(
    () => reconcileManyStatements(visibleStatements, visibleTransactions),
    [visibleStatements, visibleTransactions],
  )

  const counts = useMemo(() => {
    let passed = 0
    let mismatch = 0
    let insufficient = 0
    for (const result of results.values()) {
      if (result.status === 'passed') passed += 1
      else if (result.status === 'mismatch') mismatch += 1
      else insufficient += 1
    }
    return { passed, mismatch, insufficient }
  }, [results])

  const rows = useMemo(
    () =>
      [...visibleStatements].sort((a, b) => (b.cycleEnd ?? '').localeCompare(a.cycleEnd ?? '')),
    [visibleStatements],
  )

  const pagination = usePagination(rows.length, null)

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="kr-page-title">账单核验</h1>
          <p>判断每个账单的交易是否完整、一致。不修复交易、不调整金额、不猜测缺失数据。</p>
        </div>
      </div>

      <div className="grid grid-stats">
        <Stat
          label="核验通过"
          value={<span data-testid="recon-passed">{counts.passed}</span>}
          hint="交易合计与银行金额一致"
        />
        <Stat
          label="不匹配"
          value={<span data-testid="recon-mismatch">{counts.mismatch}</span>}
          hint="有足够信息但金额不一致"
        />
        <Stat
          label="信息不足"
          value={<span data-testid="recon-insufficient">{counts.insufficient}</span>}
          hint="缺少可靠的银行金额字段"
        />
      </div>

      {rows.length === 0 ? (
        <div className="kr-panel">
          <EmptyState title="还没有任何账单" hint="导入银行账单后，这里会显示每个账单的核验结果。" />
        </div>
      ) : (
        <div className="kr-panel" data-testid="recon-page">
          <TableRegion label="账单核验结果">
            <table className="kr-table">
              <thead>
                <tr>
                  <th scope="col">账单</th>
                  <th scope="col" className="kr-number">交易数量</th>
                  <th scope="col" className="kr-number">系统计算合计</th>
                  <th scope="col" className="kr-number">银行金额</th>
                  <th scope="col" className="kr-number">差额</th>
                  <th scope="col">状态</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(pagination.start, pagination.end).map((statement) => {
                  const result = results.get(statement.id)
                  if (!result) return null
                  return (
                    <tr key={statement.id} data-testid="recon-row">
                      <td>
                        {bankName(statement.bank)} 尾号{statement.cardLast4}
                        <div className="kr-caption">
                          {statement.cycleStart && statement.cycleEnd
                            ? `${statement.cycleStart} ~ ${statement.cycleEnd}`
                            : '账单周期未知'}
                        </div>
                        <div className="kr-caption wrap-text">{statement.sourceFileName}</div>
                      </td>
                      <td className="kr-number" data-testid="recon-count">
                        {result.transactionCount}
                      </td>
                      <td className="kr-number" data-testid="recon-total">
                        {formatMinor(result.transactionTotalMinor, result.currency)}
                      </td>
                      <td className="kr-number" data-testid="recon-expected">
                        {result.expectedTotalMinor === null ? '—' : formatMinor(result.expectedTotalMinor, result.currency)}
                      </td>
                      <td className="kr-number" data-testid="recon-difference">
                        {result.differenceMinor === null ? '—' : formatMinor(result.differenceMinor, result.currency)}
                      </td>
                      <td>
                        <span data-testid={`recon-status-${result.status}`}>
                          <ReconBadge status={result.status} />
                        </span>
                        <div className="kr-caption">{result.reason}</div>
                        {result.status === 'mismatch' ? (
                          <div>
                            <a className="kr-button" data-size="compact" href={pageHref('review', { statement: statement.id })} data-testid="recon-goto-review">
                              去复核
                            </a>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableRegion>
          <Pagination label="账单核验" pagination={pagination} unit="份" />
          <div className="card-pad">
            <p className="kr-caption">
              核验规则 统计该账单下交易金额总和，与银行可靠金额字段比较；缺失银行金额时标记为信息不足，不伪造。{describeReconciliationStatus('passed')} /
              {describeReconciliationStatus('mismatch')} /{describeReconciliationStatus('insufficient')}。
            </p>
          </div>
        </div>
      )}
    </>
  )
}

function ReconBadge({ status }: { status: 'passed' | 'mismatch' | 'insufficient' }) {
  if (status === 'passed') return <Badge tone="ok">通过</Badge>
  if (status === 'mismatch') return <Badge tone="danger">不匹配</Badge>
  return <Badge tone="warn">信息不足</Badge>
}
