import { needsBankColumnChoice, hasUnresolvedDirection, effectiveDirection, effectiveCurrencyForDirection, effectiveAmountForDirection } from '../../core/direction'
import { transactionDisplayDescription } from '../../core/descriptionNormalizer'
import { canAcknowledgeStatement, statementNeedsReview } from '../../core/statementState'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ReviewPagination, useReviewPagination } from '../components/ReviewPagination'
import { useApp } from '../../app/AppStore'
import { formatMinor } from '../../core/money'
import { buildDuplicateReviewDetails } from '../../core/migrationAudit'
import { REVIEW_FLAG_LABELS, bankName, type Transaction } from '../../core/types'
import { MAX_NOTE_CHARS } from '../../backup/validation'
import {
  Badge,
  DemoBadge,
  EmptyState,
  FlagList,
  ReconciliationChecks,
  ReviewStatusBadge,
  StatementStatusBadge,
  DirectionBadge,
} from '../components/ui'

export function ReviewPage() {
  const { visibleStatements, visibleTransactions, updateTransaction, reviewTransactions, saveNote, state, recomputeStatement, acknowledgeStatement } = useApp()
  const [tab, setTab] = useState<'statements' | 'transactions'>('statements')
  const [showAllStatements, setShowAllStatements] = useState(false)
  const [selectedStatement, setSelectedStatement] = useState<string | null>(null)
  const [draft, setDraft] = useState({ demoMode: state.demoMode, text: '' })
  const draftNote = draft.demoMode === state.demoMode ? draft.text : ''
  const [noteError, setNoteError] = useState<string | null>(null)
  useEffect(() => { setDraft({ demoMode: state.demoMode, text: '' }); setNoteError(null) }, [state.demoMode])
  const [recomputing, setRecomputing] = useState(false)
  const [recomputeError, setRecomputeError] = useState<string | null>(null)
  const transactionsById = useMemo(() => new Map(visibleTransactions.map((tx) => [tx.id, tx])), [visibleTransactions])

  const flaggedStatements = useMemo(
    // Imported history has no balance to reconcile, so it never enters the review queue.
    () => visibleStatements.filter(statementNeedsReview),
    [visibleStatements],
  )
  const flaggedTransactions = useMemo(
    () =>
      visibleTransactions.filter(
        (tx) => {
          const flags = tx.flags.filter(flag => flag !== 'uncategorized')
          return tx.reviewStatus !== 'rejected' && ((tx.reviewStatus === 'pending' && (tx.flags.length === 0 || flags.length > 0)) ||
            flags.length > 0 || hasUnresolvedDirection(tx))
        },
      ),
    [visibleTransactions],
  )

  const reviewStatements = showAllStatements ? visibleStatements : flaggedStatements
  const statementPagination = useReviewPagination(reviewStatements.length, `${state.demoMode}:${showAllStatements}`)
  const pageStatements = reviewStatements.slice(statementPagination.start, statementPagination.end)
  const active = pageStatements.find(s => s.id === selectedStatement) ?? pageStatements[0] ?? null
  const statementTransactions = useMemo(
    () => active ? visibleTransactions.filter(tx => tx.statementId === active.id) : [], [active, visibleTransactions],
  )
  const detailPagination = useReviewPagination(statementTransactions.length, active?.id)
  const transactionPagination = useReviewPagination(flaggedTransactions.length, state.demoMode)
  const pageTransactions = useMemo(() => flaggedTransactions.slice(transactionPagination.start, transactionPagination.end),
    [flaggedTransactions, transactionPagination.start, transactionPagination.end])
  const duplicateDetails = useMemo(() => buildDuplicateReviewDetails(visibleTransactions,
    pageTransactions.filter(tx => tx.flags.includes('suspected_duplicate'))), [visibleTransactions, pageTransactions])
  const flaggedById = useMemo(() => new Map(flaggedTransactions.map(tx => [tx.id, tx])), [flaggedTransactions])
  const [selection, setSelection] = useState({ demoMode: state.demoMode, ids: new Set<string>() })
  const selectedIds = useMemo(() => selection.demoMode === state.demoMode
    ? [...selection.ids].filter(id => flaggedById.has(id)) : [], [selection, state.demoMode, flaggedById])
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const allPageSelected = pageTransactions.length > 0 && pageTransactions.every(tx => selectedSet.has(tx.id))
  const pageCheckbox = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (pageCheckbox.current) pageCheckbox.current.indeterminate = !allPageSelected && pageTransactions.some(tx => selectedSet.has(tx.id))
  }, [allPageSelected, pageTransactions, selectedSet, tab])
  const [confirmation, setConfirmation] = useState<{ ids: string[]; decision: 'confirmed' | 'rejected'; demoMode: boolean } | null>(null)
  const confirmationRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = confirmationRef.current
    if (!element || !confirmation || confirmation.demoMode !== state.demoMode) return
    if (typeof element.showModal === 'function') element.showModal()
    else element.setAttribute('open', '')
  }, [confirmation, state.demoMode])
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [reviewBusy, setReviewBusy] = useState(false)
  const submitting = useRef(false)
  useEffect(() => {
    setSelection({ demoMode: state.demoMode, ids: new Set() }); setConfirmation(null); setReviewError(null)
  }, [state.demoMode])
  const choose = (ids: string[], checked: boolean) => setSelection(current => {
    const next = new Set(current.demoMode === state.demoMode ? [...current.ids].filter(id => flaggedById.has(id)) : [])
    for (const id of ids) { if (checked) next.add(id); else next.delete(id) }
    return { demoMode: state.demoMode, ids: next }
  })
  const dismissConfirmation = () => {
    confirmationRef.current?.close?.()
    setConfirmation(null)
  }
  const applyBatch = async () => {
    if (!confirmation || submitting.current || confirmation.demoMode !== state.demoMode) return
    submitting.current = true; setReviewBusy(true); setReviewError(null)
    try {
      await reviewTransactions(confirmation.ids, confirmation.decision)
      setSelection({ demoMode: state.demoMode, ids: new Set() }); dismissConfirmation()
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : '批量复核失败，本次操作未提交，请重试。')
    } finally { submitting.current = false; setReviewBusy(false) }
  }
  const confirmTransaction = async (tx: Transaction, decision: 'confirmed' | 'rejected'): Promise<void> => {
    if (submitting.current) return
    submitting.current = true; setReviewBusy(true); setReviewError(null)
    try { await updateTransaction({ id: tx.id, reviewStatus: decision, flags: decision === 'confirmed' ? [] : tx.flags }) }
    catch (error) { setReviewError(error instanceof Error ? error.message : '复核失败，请重试。') }
    finally { submitting.current = false; setReviewBusy(false) }
  }
  const noteEntries = useMemo(() => Object.entries(state.notes), [state.notes])
  const notePagination = useReviewPagination(noteEntries.length, state.demoMode)

  const recompute = async (statementId: string): Promise<void> => {
    setRecomputing(true)
    setRecomputeError(null)
    try {
      await recomputeStatement(statementId)
    } catch (error) {
      setRecomputeError(error instanceof Error ? error.message : '保存对账结果失败，请重试。')
    } finally {
      setRecomputing(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="kr-page-title">人工复核</h1>
          <p>{state.demoMode ? '演示交易的修改与备注仅在本次会话内保留，重新生成或刷新后重置。' : '对账差额和疑似重复的交易会集中在这里，复核状态会持久保存在本机。'}</p>
        </div>
        <div className="kr-actions" role="group" aria-label="复核类型">
          <button className="kr-button" data-variant={tab === 'statements' ? 'primary' : undefined} type="button" aria-pressed={tab === 'statements'} onClick={() => setTab('statements')}>
            账单对账 {flaggedStatements.length}
          </button>
          <button className="kr-button" data-variant={tab === 'transactions' ? 'primary' : undefined} type="button" aria-pressed={tab === 'transactions'} onClick={() => setTab('transactions')}>
            交易复核 {flaggedTransactions.length}
          </button>
        </div>
      </div>

      {reviewError && !confirmation ? <div className="kr-alert" data-tone="error" role="alert">{reviewError}</div> : null}
      {confirmation && confirmation.demoMode === state.demoMode ? (
        <dialog ref={confirmationRef} className="kr-dialog" onCancel={event => {
          event.preventDefault()
          if (!reviewBusy) dismissConfirmation()
        }} aria-labelledby="bulk-review-title">
          <h2 className="kr-section-heading" id="bulk-review-title">{confirmation.decision === 'confirmed' ? '批量确认交易' : '批量排除交易'}</h2>
          <p>确定批量{confirmation.decision === 'confirmed' ? '确认' : '排除'} {confirmation.ids.length.toLocaleString('en-US')} 笔交易吗？</p>
          <p>{confirmation.decision === 'confirmed' ? '确认后将接受所选交易当前已有的借贷方向，并清除所选交易的复核标记。交易原始金额和银行来源证据不会改变。' : '排除后会保留原有标记，所选交易将退出复核队列。'}</p>
          {confirmation.decision === 'confirmed' && confirmation.ids.some(id => flaggedById.get(id)?.flags.includes('suspected_duplicate')) ? <p className="kr-alert" data-tone="warning">所选记录包含疑似重复交易：确认后会清除疑似重复标记，这些交易将不再因该标记进入复核队列。请先核对来源和交易次数。</p> : null}
          {confirmation.ids.some(id => !flaggedById.has(id)) ? <p role="alert">待复核记录已变化，请取消并重新选择。</p> : null}
          {reviewError ? <p className="kr-alert" data-tone="error" role="alert">{reviewError}</p> : null}
          <div className="kr-actions">
            <button className="kr-button" type="button" disabled={reviewBusy} onClick={dismissConfirmation}>取消</button>
            <button className="kr-button" data-variant={confirmation.decision === 'confirmed' ? 'primary' : 'danger'} type="button" aria-busy={reviewBusy} disabled={reviewBusy || confirmation.ids.some(id => !flaggedById.has(id))} onClick={() => void applyBatch()}>
              {reviewBusy ? '正在提交…' : confirmation.decision === 'confirmed' ? '确定批量确认' : '确定批量排除'}
            </button>
          </div>
        </dialog>
      ) : null}
      {recomputeError ? <div className="kr-alert" data-tone="error" role="alert">{recomputeError}</div> : null}

      {tab === 'statements' ? (
        <label className="kr-actions kr-label">
          <input type="checkbox" checked={showAllStatements} onChange={event => setShowAllStatements(event.target.checked)} />
          显示全部账单（可重新核对历史状态）
        </label>
      ) : null}

      {tab === 'statements' ? (
        reviewStatements.length === 0 ? (
          <div className="kr-panel">
            <EmptyState title="所有账单都已通过对账" hint="导入新账单后，若账单汇总与交易明细不一致，会在这里列出差额。" />
          </div>
        ) : (
          <>
            <div className="kr-panel">
              <div className="kr-table-wrap" role="region" aria-label="待复核账单列表" tabIndex={0}>
                <table className="kr-table">
                  <thead>
                    <tr>
                      <th scope="col">账单</th>
                      <th scope="col">状态</th>
                      <th scope="col" className="kr-number">本期应还</th>
                      <th scope="col" className="kr-number">交易数</th>
                      <th scope="col">来源</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageStatements.map((statement) => (
                      <tr key={statement.id} className="selectable-row" onClick={() => setSelectedStatement(statement.id)}>
                        <td>
                          <label className="kr-actions row-tight nowrap">
                            <input type="radio" name="review-statement" checked={active?.id === statement.id}
                              onChange={() => setSelectedStatement(statement.id)} />
                            {bankName(statement.bank)} 尾号{statement.cardLast4}
                          </label>
                          <div className="kr-caption">
                            {statement.cycleStart && statement.cycleEnd ? `${statement.cycleStart} ~ ${statement.cycleEnd}` : '账单周期未知'}
                          </div>
                        </td>
                        <td>
                          <StatementStatusBadge statement={statement} />
                          {statement.isDemo ? <DemoBadge /> : null}
                        </td>
                        <td className="kr-number">
                          {statement.summary.currentBalanceMinor === null ? '—' : formatMinor(statement.summary.currentBalanceMinor)}
                        </td>
                        <td className="kr-number">{statement.transactionCount}</td>
                        <td className="kr-caption wrap-text">{statement.sourceFileName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ReviewPagination label="账单对账" pagination={statementPagination} />
            {active ? (
              <aside className="kr-detail stack" aria-labelledby="statement-review-title">
                <div className="card-head">
                  <div>
                    <h2 className="kr-section-heading" id="statement-review-title">
                      {bankName(active.bank)} 尾号{active.cardLast4} 对账明细
                    </h2>
                    <p>
                      交易修改后自动保存对账结果；也可重新核对并保存历史账单状态。
                    </p>
                  </div>
                  {canAcknowledgeStatement(active) || active.reconciliationAcknowledged ? (
                    <button className="kr-button" data-size="compact" type="button" disabled={recomputing || state.demoMode} onClick={() => {
                      setRecomputing(true); setRecomputeError(null)
                      void acknowledgeStatement(active.id, !active.reconciliationAcknowledged)
                        .catch((error: unknown) => setRecomputeError(error instanceof Error ? error.message : '保存失败，请重试。'))
                        .finally(() => setRecomputing(false))
                    }}>
                      {active.reconciliationAcknowledged ? '撤销无需对账确认' : '确认无需对账'}
                    </button>
                  ) : null}
                  <button className="kr-button" data-size="compact" type="button" disabled={recomputing || state.demoMode} onClick={() => void recompute(active.id)}>
                    {recomputing ? '正在保存对账结果…' : '重新核对并保存'}
                  </button>
                </div>
                <div className="stack">
                  <ReconciliationChecks statement={active} />

                  <h3 className="kr-card-title">账单汇总原始值</h3>
                  <div className="kr-table-wrap" role="region" aria-label="账单汇总原始值" tabIndex={0}>
                    <table className="kr-table">
                      <thead>
                        <tr>
                          <th scope="col">字段</th>
                          <th scope="col" className="kr-number">金额</th>
                        </tr>
                      </thead>
                      <tbody>
                        <SummaryRow label="上期余额" minor={active.summary.previousBalanceMinor} />
                        <SummaryRow label="本期新增支出" minor={active.summary.newDebitMinor} />
                        <SummaryRow label="本期还款及其他贷记" minor={active.summary.newCreditMinor} />
                        <SummaryRow label="费用" minor={active.summary.chargeMinor} />
                        <SummaryRow label="利息" minor={active.summary.interestMinor} />
                        <SummaryRow label="本期调整金额" minor={active.summary.adjustmentMinor ?? null} />
                        <SummaryRow label="本期应还" minor={active.summary.currentBalanceMinor} strong />
                        <SummaryRow label="最小还款额" minor={active.summary.minimumPaymentMinor} />
                      </tbody>
                    </table>
                  </div>

                  <h3 className="kr-card-title">该账单的交易（{statementTransactions.length} 笔）</h3>
                  <div className="kr-table-wrap" role="region" aria-label="该账单的交易" tabIndex={0}>
                    <table className="kr-table">
                      <thead>
                        <tr>
                          <th scope="col" className="kr-number">交易日</th>
                          <th scope="col">描述</th>
                          <th scope="col" className="kr-number">金额</th>
                          <th scope="col">方向</th>
                          <th scope="col">复核</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statementTransactions.slice(detailPagination.start, detailPagination.end).map((tx) => (
                          <tr key={tx.id}>
                            <td className="kr-number">{tx.transactionDate}</td>
                            <td className="wrap-text" title={tx.rawDescription}>
                              {transactionDisplayDescription(tx)}
                            </td>
                            <td className="kr-number">
                              {formatMinor(effectiveAmountForDirection(tx) ?? tx.settlementAmountMinor, effectiveCurrencyForDirection(tx))}
                      {tx.directionResolution ? <small className="kr-caption amount-note">原始：{formatMinor(tx.settlementAmountMinor, tx.settlementCurrency)}</small> : null}
                            </td>
                            <td>
                              <DirectionBadge direction={effectiveDirection(tx)} />
                            </td>
                            <td>
                              <ReviewStatusBadge status={tx.reviewStatus} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ReviewPagination label="账单交易" pagination={detailPagination} />
                </div>
              </aside>
            ) : null}
          </>
        )
      ) : flaggedTransactions.length === 0 ? (
        <div className="kr-panel">
          <EmptyState title="没有需要复核的交易" hint="疑似重复或低置信度的交易会出现在这里。" />
        </div>
      ) : (
        <div className="kr-panel">
          <div className="card-pad stack">
            <div className="kr-actions">
              <button className="kr-button" data-size="compact" type="button" disabled={reviewBusy} onClick={() => choose(flaggedTransactions.map(tx => tx.id), true)}>全选全部待复核 {flaggedTransactions.length.toLocaleString('en-US')} 笔</button>
              <button className="kr-button" data-size="compact" type="button" disabled={reviewBusy || selectedIds.length === 0} onClick={() => setSelection({ demoMode: state.demoMode, ids: new Set() })}>清空选择</button>
              <span data-testid="review-selection-count">已选择 {selectedIds.length.toLocaleString('en-US')} 笔</span>
              <button className="kr-button" data-size="compact" type="button" disabled={reviewBusy || selectedIds.length === 0} onClick={() => { setReviewError(null); setConfirmation({ ids: [...selectedIds], decision: 'confirmed', demoMode: state.demoMode }) }}>批量确认</button>
              <button className="kr-button" data-size="compact" data-variant="danger" type="button" disabled={reviewBusy || selectedIds.length === 0} onClick={() => { setReviewError(null); setConfirmation({ ids: [...selectedIds], decision: 'rejected', demoMode: state.demoMode }) }}>批量排除</button>
            </div>
          </div>
          <div className="kr-table-wrap" role="region" aria-label="待复核交易" tabIndex={0}>
            <table className="kr-table" data-testid="review-table">
              <thead>
                <tr>
                  <th scope="col"><input ref={pageCheckbox} type="checkbox" aria-label="全选当前页" checked={allPageSelected} disabled={reviewBusy} onChange={event => choose(pageTransactions.map(tx => tx.id), event.target.checked)} /></th>
                  <th scope="col" className="kr-number">交易日</th>
                  <th scope="col">描述</th>
                  <th scope="col" className="kr-number">金额</th>
                  <th scope="col">方向</th>
                  <th scope="col">原因</th>
                  <th scope="col">复核状态</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {pageTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td><input type="checkbox" aria-label={`选择交易 ${tx.id}`} value={tx.id} checked={selectedSet.has(tx.id)} disabled={reviewBusy} onChange={event => choose([tx.id], event.target.checked)} /></td>
                    <td className="kr-number">{tx.transactionDate}</td>
                    <td className="wrap-text" title={tx.rawDescription}>
                      {transactionDisplayDescription(tx)}
                    </td>
                    <td className="kr-number">
                      {formatMinor(effectiveAmountForDirection(tx) ?? tx.settlementAmountMinor, effectiveCurrencyForDirection(tx))}
                      {tx.directionResolution ? <small className="kr-caption amount-note">原始：{formatMinor(tx.settlementAmountMinor, tx.settlementCurrency)}</small> : null}
                    </td>
                    <td>
                      <DirectionBadge direction={effectiveDirection(tx)} />
                    </td>
                    <td>
                      <FlagList flags={tx.flags} />
                      {hasUnresolvedDirection(tx) ? <DirectionReview transaction={tx} busy={reviewBusy}
                        onResolve={async resolution => {
                          if (submitting.current) return
                          submitting.current = true; setReviewBusy(true); setReviewError(null)
                          try { await updateTransaction({ id: tx.id, directionResolution: resolution }) }
                          catch (error) { setReviewError(error instanceof Error ? error.message : String(error)) }
                          finally { submitting.current = false; setReviewBusy(false) }
                        }} /> : null}
                      {tx.flags.includes('suspected_duplicate') ? (
                        <DuplicateComparison
                          transaction={tx}
                          candidates={(duplicateDetails.get(tx.id)?.candidateIds ?? []).flatMap((id) => {
                            const peer = transactionsById.get(id)
                            return peer ? [peer] : []
                          })}
                          candidateCount={duplicateDetails.get(tx.id)?.candidateCount ?? 0}
                          differingFields={duplicateDetails.get(tx.id)?.differingFields ?? []}
                        />
                      ) : null}
                    </td>
                    <td>
                      <ReviewStatusBadge status={tx.reviewStatus} />
                    </td>
                    <td>
                      <div className="kr-actions row-tight">
                        <button className="kr-button" data-size="compact" type="button" disabled={reviewBusy || hasUnresolvedDirection(tx)} onClick={() => void confirmTransaction(tx, 'confirmed')}>
                          确认
                        </button>
                        <button className="kr-button" data-size="compact" data-variant="danger" type="button" disabled={reviewBusy} onClick={() => void confirmTransaction(tx, 'rejected')}>
                          排除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ReviewPagination label="交易复核" pagination={transactionPagination} />
        </div>
      )}

      {state.demoMode ? (
        <div className="kr-alert" data-tone="warning">
          <DemoBadge />
          <div>
            <strong>演示备注与真实备注隔离</strong>
            <p>演示交易修改与备注仅保存在当前页面会话的内存中；切换模式后保留，重新生成、刷新或重新打开应用后清除，不写入真实账本或备份。</p>
          </div>
        </div>
      ) : null}

      {flaggedTransactions.length > 0 ? (
        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">复核备注</h2>
              <p>{state.demoMode ? '针对第一笔演示交易记录备注，仅在本次会话中保留。' : '可以针对第一笔待复核交易记录备注，备注会持久保存在本机'}</p>
            </div>
          </div>
          <div className="card-pad kr-actions">
            <input
              className="kr-input grow-input"
              aria-label="复核备注"
              placeholder="例如：与银行 App 对账一致，确认为退款"
              value={draftNote}
              // Cap new input at the validated backup bound; previously stored
              // longer notes remain fully backable up to the same bound.
              maxLength={MAX_NOTE_CHARS}
              onChange={(event) => setDraft({ demoMode: state.demoMode, text: event.target.value })}
            />
            <button
              className="kr-button"
              type="button"
              onClick={() => {
                const target = flaggedTransactions[0]
                if (!target) return
                setNoteError(null)
                void saveNote(target.id, draftNote).then(() => setDraft({ demoMode: state.demoMode, text: '' })).catch(error => {
                  setNoteError(error instanceof Error ? error.message : '保存备注失败，请重试。')
                })
              }}
            >
              保存备注
            </button>
          </div>
          {noteError ? <div className="kr-alert" data-tone="error" role="alert">{noteError}</div> : null}
          {Object.keys(state.notes).length > 0 ? (
            <div className="card-pad stack">
              {noteEntries.slice(notePagination.start, notePagination.end).map(([id, note]) => {
                const tx = transactionsById.get(id)
                return (
                  <div key={id} className="kr-check check">
                    <Badge tone="muted">备注</Badge>
                    <div>
                      <div>{note}</div>
                      <div className="kr-caption">{tx ? `${tx.transactionDate} ${transactionDisplayDescription(tx)}` : '该交易已不存在'}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : null}
          {noteEntries.length > 0 ? <ReviewPagination label="复核备注" pagination={notePagination} /> : null}
        </div>
      ) : null}
    </>
  )
}

function SummaryRow({ label, minor, strong }: { label: string; minor: number | null; strong?: boolean }) {
  return (
    <tr>
      <td style={strong ? { fontWeight: 600 } : undefined}>{label}</td>
      <td className="kr-number" style={strong ? { fontWeight: 600 } : undefined}>
        {minor === null ? '—' : formatMinor(minor)}
      </td>
    </tr>
  )
}

export const REVIEW_FLAG_ORDER = Object.keys(REVIEW_FLAG_LABELS) as Array<keyof typeof REVIEW_FLAG_LABELS>

const DIFFERENCE_LABELS: Record<string, string> = {
  postingDate: '入账日', description: '描述', type: '历史身份类型（非业务事实）', direction: '方向',
  transactionCurrency: '原币币种', transactionAmountMinor: '原币金额',
}

function DuplicateComparison({ transaction, candidates, candidateCount, differingFields }: {
  transaction: Transaction; candidates: Transaction[]; candidateCount: number; differingFields: string[]
}) {
  return (
    <details data-testid="duplicate-comparison">
      <summary>查看疑似重复对照（{candidateCount} 笔候选）</summary>
      <p>保留全部记录；确认前统计可能重复累计。以下最多显示 3 笔候选，不代表同一真实交易。</p>
      <p>示例差异：{differingFields.map((field) => DIFFERENCE_LABELS[field] ?? field).join('、') || '所列业务字段相同，仍需核实来源和交易次数'}</p>
      {candidates.length === 0 ? <p>当前账本无法定位候选，请对照原始文件核实。</p> : null}
      <div className="kr-table-wrap" role="region" aria-label="疑似重复交易对照" tabIndex={0}>
        <table className="kr-table">
          <thead><tr><th scope="col">记录</th><th scope="col">银行 / 卡尾号</th><th scope="col" className="kr-number">交易日 / 入账日</th><th scope="col">描述</th><th scope="col" className="kr-number">原币金额</th><th scope="col" className="kr-number">结算金额</th><th scope="col">方向</th><th scope="col">来源</th><th scope="col">复核状态</th></tr></thead>
          <tbody>{[transaction, ...candidates].map((row, index) => (
            <tr key={row.id}>
              <td>{index === 0 ? '当前交易' : '候选交易'}</td>
              <td>{bankName(row.bank)} / {row.cardLast4}</td>
              <td className="kr-number">{row.transactionDate} / {row.postingDate}</td><td className="wrap-text">{transactionDisplayDescription(row)}</td>
              <td className="kr-number">{row.transactionCurrency} {formatMinor(row.transactionAmountMinor, row.transactionCurrency)}</td>
              <td className="kr-number">{row.settlementCurrency} {formatMinor(row.settlementAmountMinor, row.settlementCurrency)}</td>
              <td><DirectionBadge direction={row.direction} /></td>
              <td>{row.sourceFileName}{row.sourceRow === null ? '' : `（来源行 ${row.sourceRow}）`}</td>
              <td><ReviewStatusBadge status={row.reviewStatus} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  )
}

/** No default for missing bank direction: the user must make an explicit choice. */
function DirectionReview({ transaction: tx, busy, onResolve }: {
  transaction: Transaction; busy: boolean
  onResolve: (resolution: NonNullable<Transaction['directionResolution']>) => Promise<void>
}) {
  const [choice, setChoice] = useState<'' | 'debit' | 'credit'>('')
  const reliable = tx.directionEvidence?.kind === 'bank'
  const selected = reliable ? tx.direction : choice
  const missingColumns = needsBankColumnChoice(tx) && !tx.bankColumnAmounts
  const resolution: Transaction['directionResolution'] = selected ? {
    method: reliable ? 'accept_bank' : 'user_choice', direction: selected,
    ...(tx.bankColumnAmounts ? { amountSource: selected === 'debit' ? 'debit_column' as const : 'credit_column' as const } : {}),
  } : undefined
  const label = selected === 'credit' ? '贷记' : '借记'
  const preview: Transaction | null = resolution && !missingColumns ? { ...tx, directionResolution: resolution } : null
  return <div className="stack" data-testid="direction-review">
    <p>{reliable ? `银行方向：${tx.direction === 'debit' ? '借记' : '贷记'}；金额符号与方向矛盾。` : '银行方向缺失或矛盾；当前方向仅为占位，必须明确选择。'}
      {tx.directionEvidence?.detail ?? '旧记录未保留独立银行方向依据。'}</p>
    {tx.bankColumnAmounts ? <div>
      <p>银行支出列（借记）：{tx.bankColumnAmounts.debit.currency} {tx.bankColumnAmounts.debit.rawText}</p>
      <p>银行存入列（贷记）：{tx.bankColumnAmounts.credit.currency} {tx.bankColumnAmounts.credit.rawText}</p>
      <p>选择方向即选择对应金额列，另一列不计入。下列兼容金额仅用于原身份校验。</p>
    </div> : null}
    {missingColumns ? <p role="alert">旧记录没有分别保存两列金额来源；原方向选择未绑定金额，不能据此入账。需要原始 PDF 的独立金额证据，不能从兼容金额补造另一列。</p> : null}
    <p>原币：{formatMinor(tx.transactionAmountMinor, tx.transactionCurrency)}；原始入账：{formatMinor(tx.settlementAmountMinor, tx.settlementCurrency)}</p>
    <details><summary>原始金额证据</summary><pre className="kr-evidence">{tx.rawText}</pre></details>
    {!reliable ? <label className="kr-field"><span className="kr-label">选择入账方向</span><select className="kr-select" aria-label="选择入账方向" value={choice} disabled={busy || missingColumns}
      onChange={event => setChoice(event.target.value as typeof choice)}>
      <option value="">请选择</option><option value="debit">借记{tx.bankColumnAmounts ? ` · 支出列 ${tx.bankColumnAmounts.debit.currency} ${tx.bankColumnAmounts.debit.rawText}` : ''}</option><option value="credit">贷记{tx.bankColumnAmounts ? ` · 存入列 ${tx.bankColumnAmounts.credit.currency} ${tx.bankColumnAmounts.credit.rawText}` : ''}</option>
    </select></label> : null}
    {preview ? <p>确认后按{label}{selected === 'debit' ? '正' : '负'}绝对值计算：原币 {formatMinor(effectiveAmountForDirection(preview, 'transaction')!, effectiveCurrencyForDirection(preview, 'transaction'))}，入账 {formatMinor(effectiveAmountForDirection(preview)!, effectiveCurrencyForDirection(preview))}；保留原始金额。</p> : null}
    <button className="kr-button" data-size="compact" disabled={busy || !selected || missingColumns} onClick={() => {
      if (resolution && !missingColumns) void onResolve(resolution)
    }}>{reliable ? `接受银行${label}方向` : '按所选方向入账'}</button>
  </div>
}
