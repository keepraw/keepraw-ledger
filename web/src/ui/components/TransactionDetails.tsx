import { useState } from 'react'
import { useApp } from '../../app/AppStore'
import { MAX_NOTE_CHARS } from '../../backup/validation'
import { transactionDisplayDescription } from '../../core/descriptionNormalizer'
import { effectiveAmountForDirection, effectiveCurrencyForDirection, effectiveDirection, hasUnresolvedDirection } from '../../core/direction'
import { formatMinor } from '../../core/money'
import { bankName, type Transaction } from '../../core/types'
import { ConfirmDialog, Dialog, Feedback, useAsyncAction } from './Actions'
import { DirectionBadge, ReviewStatusBadge } from './ui'

export function TransactionAmount({ tx }: { tx: Transaction }) {
  const amount = effectiveAmountForDirection(tx)
  return <>
    {formatMinor(amount ?? tx.settlementAmountMinor, effectiveCurrencyForDirection(tx))}
    {tx.directionResolution ? <small className="kr-caption amount-note">原始：{formatMinor(tx.settlementAmountMinor, tx.settlementCurrency)}</small>
      : amount === null ? <small className="kr-caption amount-note">方向待解决，未计入统计</small> : null}
  </>
}

export function TransactionDirection({ tx }: { tx: Transaction }) {
  return hasUnresolvedDirection(tx) && tx.directionEvidence?.kind !== 'bank'
    ? <>待选择</> : <DirectionBadge direction={effectiveDirection(tx)} />
}

export function NoteEditor({ tx, onBusy }: { tx?: Transaction; onBusy?: (value: boolean) => void }) {
  const { state, saveNote, visibleTransactions } = useApp()
  const [draft, setDraft] = useState<{ id: string; text: string; original: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  // Pin a draft to the transaction that was visible when typing began.
  const id = draft?.id ?? tx?.id
  const action = useAsyncAction(id)
  if (!id) return null
  const target = id === tx?.id ? tx : visibleTransactions.find(row => row.id === id)
  const saved = state.notes[id] ?? ''
  const text = draft?.text ?? saved
  const changed = draft && draft.original !== saved
  const submit = (remove: boolean) => {
    if (!target || changed || (!remove && !text.trim())) return
    void action.run(async () => {
      onBusy?.(true)
      try {
        await saveNote(id, remove ? '' : text, saved)
        setDraft(null)
        setDeleting(false)
        return remove ? '备注已删除。' : '备注已保存。'
      } finally { onBusy?.(false) }
    })
  }
  return <div className="stack">
    <p className="kr-caption">{target
      ? `备注对象 · ${target.transactionDate ?? '日期未知'} · ${transactionDisplayDescription(target)} · ${effectiveCurrencyForDirection(target)} ${formatMinor(effectiveAmountForDirection(target) ?? target.settlementAmountMinor, effectiveCurrencyForDirection(target))}`
      : '原交易已不存在，请复制保留草稿。'}</p>
    {draft && target && id !== tx?.id && !changed && <p role="status">当前列表已变化，草稿仍属于上面这笔交易。</p>}
    {changed && <p role="alert">原备注已变化，请复制保留草稿后取消编辑，核对最新内容。</p>}
    <div className="kr-actions">
      <textarea className="kr-input grow-input note-input" aria-label="复核备注" rows={2}
        placeholder="例如：与银行 App 对账一致，确认为退款" maxLength={MAX_NOTE_CHARS}
        value={text} disabled={action.busy}
        onChange={event => {
          action.reset()
          setDraft({ id, text: event.target.value, original: draft?.original ?? saved })
        }} />
      <button className="kr-button" type="button" aria-busy={action.busy}
        disabled={action.busy || !target || !!changed || !text.trim() || text.trim() === saved}
        onClick={() => submit(false)}>保存备注</button>
      {draft && !deleting && <button className="kr-button" type="button" disabled={action.busy} onClick={() => { action.reset(); setDraft(null) }}>取消编辑</button>}
      {saved && (!draft || deleting) && <button className="kr-button" data-variant="danger" type="button" disabled={!target || action.busy}
        onClick={() => { action.reset(); setDraft({ id, text: saved, original: saved }); setDeleting(true) }}>删除备注</button>}
    </div>
    {deleting ? <ConfirmDialog title="删除这笔交易的备注？" confirmLabel="确定删除" danger busy={action.busy}
      disabled={!target || !!changed} onCancel={() => { action.reset(); setDeleting(false); setDraft(null) }} onConfirm={() => submit(true)}>
      <p>仅删除备注，交易和复核状态会保留。</p>
      <p>{text}</p>
      {(!target || changed) && <p role="alert">交易或备注已变化，请取消后重新核对。</p>}
      <Feedback action={action} />
    </ConfirmDialog> : <Feedback action={action} />}
  </div>
}

export function TransactionDescription({ tx, showOriginal = false }: { tx: Transaction; showOriginal?: boolean }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const description = transactionDisplayDescription(tx)
  return <>
    <button type="button" className="description-link" aria-haspopup="dialog"
      title={showOriginal ? `${description}｜原始：${tx.rawDescription}` : tx.rawDescription}
      onClick={() => setOpen(true)}>{description || '查看交易详情'}</button>
    {open && <Dialog title="交易详情" busy={busy} onCancel={() => setOpen(false)}>
      <div className="stack">
        <p>{bankName(tx.bank)} · 尾号 {tx.cardLast4} · {tx.transactionDate ?? '日期未知'} · <ReviewStatusBadge status={tx.reviewStatus} /></p>
        <p>{description} · <TransactionDirection tx={tx} /> {effectiveCurrencyForDirection(tx)} <TransactionAmount tx={tx} /></p>
        <p>原始交易金额 {tx.transactionCurrency} {formatMinor(tx.transactionAmountMinor, tx.transactionCurrency)} · 入账日 {tx.postingDate ?? '未知'}</p>
        <p>原始描述 {tx.rawDescription}</p>
        <p className="kr-caption">{tx.sourceFileName}{tx.sourcePage != null && ` · 第 ${tx.sourcePage} 页`}{tx.sourceRow != null && ` · 来源行 ${tx.sourceRow}`}</p>
        <pre className="kr-evidence">{tx.rawText || '没有原始片段'}</pre>
        <NoteEditor tx={tx} onBusy={setBusy} />
        <div className="kr-actions"><button className="kr-button" type="button" disabled={busy} onClick={() => setOpen(false)}>关闭</button></div>
      </div>
    </Dialog>}
  </>
}
