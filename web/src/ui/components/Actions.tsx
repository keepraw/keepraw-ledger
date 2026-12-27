import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export function useAsyncAction(scope?: string | boolean) {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string; scope?: string | boolean } | null>(null)
  const run = async (operation: () => Promise<string | void>) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setMessage(null)
    try {
      const text = await operation()
      if (text) setMessage({ ok: true, text, scope })
    } catch (error) {
      setMessage({ ok: false, scope, text: error instanceof Error ? error.message : '操作失败，请重试。' })
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, run, message: message?.scope === scope ? message : null, reset: () => setMessage(null) }
}

export function Feedback({ action, errorId }: { action: ReturnType<typeof useAsyncAction>; errorId?: string }) {
  const { message } = action
  if (!message) return null
  return <div className="kr-alert" data-tone={message.ok ? 'success' : 'error'}
    data-testid={message.ok ? undefined : errorId} role={message.ok ? 'status' : 'alert'}>{message.text}</div>
}

export function Dialog({ title, children, busy, onCancel }: {
  title: string; children: ReactNode; busy?: boolean; onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => dialog.close?.()
  }, [])
  return (
    <dialog ref={ref} className="kr-dialog" aria-labelledby={id} onCancel={event => {
      event.preventDefault()
      event.stopPropagation()
      if (!busy) onCancel()
    }}>
      <h2 className="kr-section-heading" id={id}>{title}</h2>
      {children}
    </dialog>
  )
}

export function ConfirmDialog({ title, children, confirmLabel, danger, busy, disabled, onCancel, onConfirm }: {
  title: string
  children: ReactNode
  confirmLabel: string
  danger?: boolean
  busy: boolean
  disabled?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog title={title} busy={busy} onCancel={onCancel}>
      {children}
      <div className="kr-actions">
        <button className="kr-button" type="button" disabled={busy} onClick={onCancel}>取消</button>
        <button className="kr-button" type="button" data-variant={danger ? 'danger' : 'primary'}
          aria-busy={busy} disabled={busy || disabled} onClick={onConfirm}>
          {busy ? '正在提交…' : confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
