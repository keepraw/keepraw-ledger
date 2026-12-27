import { ConfirmDialog, Feedback, useAsyncAction } from '../components/Actions'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../app/AppStore'
import { getAttachment, listArchiveFiles, setArchiveFileExternal, storageEstimate, type ArchiveStatus } from '../../db/repository'
import { triggerDownload } from '../../export/tabular'
import { getDemoSnapshot } from '../../demo/demoStore'
import { parserCatalog } from '../../parsers/registry'
import { Badge, DemoBadge, TableRegion } from '../components/ui'
import { RawFileManagement } from '../components/RawFileManagement'

export function SettingsPage() {
  const { state, setSettings, backupData, backupFull, exportLedgerXlsx, restore, archiveStatus, clearData, loadDemoData, repairBocDescriptions } = useApp()
  const json = useAsyncAction()
  const excel = useAsyncAction(state.demoMode)
  const archive = useAsyncAction(state.demoMode)
  // Restoring settings can change Demo Mode before the success message is shown.
  const recovery = useAsyncAction()
  const archiveBusy = archive.busy || recovery.busy
  const repair = useAsyncAction()
  const files = useAsyncAction()
  const clear = useAsyncAction()
  const [confirmation, setConfirmation] = useState<{ kind: 'clear'; includeDemo: boolean } |
    { kind: 'external'; hash: string; fileName: string; revision: Awaited<ReturnType<typeof listArchiveFiles>>['revision'] } | null>(null)
  const [preferenceError, setPreferenceError] = useState(false)
  const changeSetting = (patch: Parameters<typeof setSettings>[0]) => {
    setPreferenceError(false)
    void setSettings(patch).catch(() => setPreferenceError(true))
  }
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null)
  const [status, setStatus] = useState<ArchiveStatus | null>(null)
  const [archiveFiles, setArchiveFiles] = useState<Awaited<ReturnType<typeof listArchiveFiles>> | null>(null)
  const restoreRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void storageEstimate().then(setUsage)
  }, [state.statements.length, state.transactions.length])

  useEffect(() => {
    if (state.demoMode) {
      setStatus(null)
      return
    }
    let active = true
    void archiveStatus().then(value => { if (active) setStatus(value) })
      .catch(() => { if (active) setStatus(null) })
    return () => { active = false }
  }, [archiveStatus, state.demoMode, state.statements.length, state.transactions.length, state.imports.length])

  useEffect(() => {
    let active = true
    if (state.demoMode) {
      setArchiveFiles(null)
      setConfirmation(null)
    } else {
      void listArchiveFiles().then(result => {
        if (active) setArchiveFiles(result)
      }).catch(() => { if (active) setArchiveFiles(null) })
    }
    return () => { active = false }
  }, [state.imports, state.demoMode])

  const updateExternal = (hash: string, external: boolean, revision: NonNullable<typeof archiveFiles>['revision']) =>
    files.run(async () => {
      try {
        await setArchiveFileExternal(hash, external, revision)
        return external ? '已设为外部保存，本机原件仍保留。' : '已恢复包含在 ZIP 中。'
      } finally {
        setConfirmation(null)
        setArchiveFiles(await listArchiveFiles())
      }
    })

  const changeExternal = async (hash: string, external: boolean) => {
    if (!archiveFiles || state.demoMode) return
    const file = archiveFiles.files.find(row => row.fileHash === hash)
    if (!file) return
    if (external) setConfirmation({ kind: 'external', hash, fileName: file.fileName, revision: archiveFiles.revision })
    else await updateExternal(hash, false, archiveFiles.revision)
  }

  const downloadOriginal = (fileHash: string) => files.run(async () => {
    const row = await getAttachment(fileHash)
    if (!row) throw new Error('原始文件已不存在，请刷新后重试。')
    triggerDownload(new Blob([row.data], { type: row.mimeType }), row.fileName)
  })

  const repairDescriptions = () => repair.run(async () => {
    const result = await repairBocDescriptions()
    return `描述修复完成：${result.updated} 笔已更新，${result.skipped} 笔跳过（原件缺失 ${result.missingFiles} 个，解析或校验失败 ${result.failedFiles} 个，其余为无法唯一匹配）。`
  })

  const realCounts = {
    statements: state.statements.filter((s) => !s.isDemo).length,
    transactions: state.transactions.filter((t) => !t.isDemo).length,
  }
  // Demo rows live in memory only (see getDemoSnapshot); the counts below
  // describe that snapshot, never the production database.
  const demoSnapshot = useMemo(() => getDemoSnapshot(), [])
  const demoCounts = {
    statements: demoSnapshot.statements.length,
    transactions: demoSnapshot.transactions.length,
  }

  return (
    <>
      {!state.demoMode && confirmation?.kind === 'external' && (
        <ConfirmDialog title="将原件设为外部保存？" confirmLabel="确定外部保存" busy={files.busy}
          onCancel={() => setConfirmation(null)} onConfirm={() => void updateExternal(confirmation.hash, true, confirmation.revision)}>
          <p>{confirmation.fileName}</p>
          <p>请先下载并妥善保存此原件。之后 ZIP 将不含此文件，本机原件、交易和备注仍会保留。</p>
        </ConfirmDialog>
      )}
      {!state.demoMode && confirmation?.kind === 'clear' && (
        <ConfirmDialog title={confirmation.includeDemo ? '清空全部数据？' : '清空真实数据？'}
          confirmLabel="确定清空" danger busy={clear.busy} onCancel={() => setConfirmation(null)}
          onConfirm={() => void clear.run(async () => {
            try {
              await clearData(confirmation.includeDemo)
              return confirmation.includeDemo ? '全部数据已清空。' : '真实数据已清空。'
            } finally { setConfirmation(null) }
          })}>
          <p>将清空本机 {realCounts.statements} 份真实账单、{realCounts.transactions} 笔交易、导入记录、原始文件与复核备注。此操作不可撤销，请先备份。</p>
        </ConfirmDialog>
      )}
      <div className="page-head">
        <div>
          <h1 className="kr-page-title">数据与设置</h1>
          <p>所有数据保存在本机浏览器的 IndexedDB 中，没有任何后端服务。</p>
        </div>
      </div>

      <div className="kr-alert" data-tone="info">
        <Badge tone="info">隐私</Badge>
        <div>
          <strong>账单不会离开这台设备</strong>
          <p>
            本项目没有后端、没有云端 AI 解析、没有统计埋点。导入的 PDF / EML / XLSX 只在浏览器进程内解析。
            请注意：清理浏览器数据、使用无痕窗口或更换设备都会导致 IndexedDB 中的数据丢失，建议定期导出备份。
          </p>
        </div>
      </div>

      {preferenceError && <div className="kr-alert" data-tone="error" role="alert">偏好设置未能保存，请检查本机存储后重试。</div>}
      <div className="grid grid-2">
        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">外观</h2>
              <p>浅色 / 深色 / 跟随系统</p>
            </div>
          </div>
          <div className="card-pad stack">
            <div className="kr-actions" role="group" aria-label="主题">
              {(['light', 'dark', 'system'] as const).map((theme) => (
                <button
                  key={theme}
                  className="kr-button"
                  data-variant={state.settings.theme === theme ? 'primary' : undefined}
                  type="button"
                  data-testid={`theme-${theme}`}
                  aria-pressed={state.settings.theme === theme}
                  onClick={() => changeSetting({ theme })}
                >
                  {theme === 'light' ? '浅色' : theme === 'dark' ? '深色' : '跟随系统'}
                </button>
              ))}
            </div>
            <p className="kr-caption">语言当前为简体中文，文案结构预留了后续扩展其它语言的空间。</p>
          </div>
        </div>

        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">演示模式</h2>
              <p>使用完全虚构的数据体验全部页面</p>
            </div>
            {state.demoMode ? <DemoBadge /> : null}
          </div>
          <div className="card-pad stack">
            <label className="kr-actions kr-label">
              <input
                type="checkbox"
                data-testid="demo-toggle"
                checked={state.demoMode}
                onChange={(event) => changeSetting({ demoMode: event.target.checked })}
              />
              <span>开启演示模式（隐藏真实数据，禁止导入）</span>
            </label>
            <p className="kr-caption">
              演示数据共 {demoCounts.statements} 份账单、{demoCounts.transactions} 笔交易，全部为虚构内容，卡尾号为 0000 / 9999。
              {state.demoMode ? '已隐藏本机原件和真实账单，关闭演示模式后可管理原件和清空账本。'
                : `真实数据 ${realCounts.statements} 份账单、${realCounts.transactions} 笔交易。`}
            </p>
            <p className="kr-caption">演示交易修改与备注仅在本次页面会话中保留，切换模式不会清除；重新生成、刷新或重新打开应用后，演示交易恢复初始状态，演示备注清空。真实账本与备份不受影响。</p>
            <button className="kr-button" type="button" onClick={() => void loadDemoData()}>
              重新生成演示数据
            </button>
          </div>
        </div>

        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">数据备份</h2>
              <p>备份本机真实账本，不含演示数据和原始文件</p>
            </div>
          </div>
          <div className="card-pad stack">
            <p className="kr-caption">
              备份 JSON（V2）用于恢复应用，不适合直接阅读。数据备份文件（credit-card-data.json）包含账单汇总、交易明细、复核状态、独立复核备注、导入记录与应用设置，不含 PDF / EML / XLSX 原始文件，适合日常备份。历史 V1 备份不含独立复核备注，从 V1 恢复时本地已有备注会原样保留，但全新设备无法从 V1 找回未被导出的备注。恢复按主键合并，同标识的已有记录、用户编辑与相同内容的备注会保留；金融字段或备注内容冲突时拒绝整个恢复。重复恢复不会产生重复数据。备份文件为本机未加密文件，请妥善保管。如需在外部查看分析，请使用下方的表格归档（XLSX）导出。
            </p>
            <div className="kr-actions">
              <button
                className="kr-button" data-variant="primary"
                type="button"
                data-testid="backup" disabled={json.busy} aria-busy={json.busy}
                onClick={event => {
                  if (event.detail < 2) void json.run(async () => { await backupData(); return '已导出本机账本备份。' })
                }}
              >
                {json.busy ? '正在生成备份…' : '备份 JSON'}
              </button>
            </div>
            <Feedback action={json} />
          </div>
        </div>

        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">表格归档</h2>
              <p>{state.demoMode ? '当前仅导出演示数据' : '导出本机账本，用于外部查看分析'}</p>
            </div>
          </div>
          <div className="card-pad stack">
            <p className="kr-caption">
              导出 XLSX 用于在 Excel / LibreOffice 中查看和分析，不可用于恢复应用。备份 JSON 用于恢复应用；导出 XLSX
              用于脱离本应用查看自有财务历史。工作簿包含 交易明细（日常查看，可直接阅读）与 Technical Metadata（迁移审计）两个工作表，前者保留银行、卡尾号、日期、说明、方向与原始币种金额，不做换算与重算，可独立打开；后者保留交易标识、账单标识、业务指纹、重复序号、来源文件、导入时间，以及仅用于身份兼容的历史类型和入账排除依据。
            </p>
            <div className="kr-actions">
              <button
                className="kr-button" data-variant="primary"
                type="button"
                data-testid="export-ledger-xlsx" disabled={excel.busy} aria-busy={excel.busy}
                onClick={event => {
                  if (event.detail < 2) void excel.run(async () => {
                    await exportLedgerXlsx()
                    return '表格归档（XLSX）已导出，可在 Excel / LibreOffice 中打开。'
                  })
                }}
              >
                {excel.busy ? '正在导出…' : '导出 XLSX'}
              </button>
            </div>
            <Feedback action={excel} />
          </div>
        </div>

        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">完整归档</h2>
              <p>ZIP 备份和恢复均操作本机真实账本，包含可访问的原始文件</p>
            </div>
          </div>
          <div className="card-pad stack">
            <p className="kr-caption">
              完整归档（ZIP 内 database.json 为 V2）包含账单、交易、复核备注与设置，以及当前浏览器实际可访问的原始文件。历史导入若缺少附件，manifest 会如实标记为 missing，不会伪造文件。历史 V1 压缩包仍可恢复，但其中的 database.json 不含独立复核备注。备份文件为本机未加密文件，并非加密云备份。
            </p>
            {!state.demoMode && status ? (
              <p className="kr-caption" data-testid="archive-status">
                原始账单状态：交易记录 {status.transactionCount} 条，原始文件已归档 {status.archivedCount} 个，缺失{' '}
                {status.missingCount} 个。
              </p>
            ) : null}
            {!state.demoMode && status && status.missingCount > 0 ? (
              <div className="kr-alert" data-tone="warning" data-testid="archive-warning">
                <Badge tone="warn">提醒</Badge>
                <div>{status.missingCount} 个历史账单没有原始文件，仅导出交易数据。建议保留好原始 PDF / EML 备查。</div>
              </div>
            ) : null}
            <div className="kr-actions">
              <button
                className="kr-button" data-variant="primary"
                type="button"
                data-testid="backup-full" disabled={archiveBusy} aria-busy={archive.busy}
                onClick={event => {
                  if (event.detail > 1) return
                  recovery.reset()
                  void archive.run(async () => {
                    try {
                      const { warning } = await backupFull()
                      return warning ? `完整归档已导出。${warning}。` : '完整归档已导出，含全部可访问原始文件。'
                    } catch (error) {
                      const detail = state.demoMode ? '请关闭演示模式后检查原件' : error instanceof Error ? error.message : '未知错误'
                      throw new Error(`完整备份失败：${detail}。请先导出备份 JSON。若文件超限，请下载并选择外部保存后重试。`)
                    }
                  })
                }}
              >
                导出完整备份
              </button>
              <button className="kr-button" disabled={archiveBusy} type="button" data-testid="restore" onClick={() => restoreRef.current?.click()}>
                从备份恢复
              </button>
              <input
                ref={restoreRef}
                type="file"
                accept="application/json,.json,.zip,application/zip"
                hidden
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  archive.reset()
                  await recovery.run(async () => {
                    const result = await restore(file)
                    if (!result.ok) throw new Error(result.message)
                    return result.message
                  })
                }}
              />
            </div>
            {archiveBusy && <span className="kr-loading" role="status">正在处理本机账本…</span>}
            <Feedback action={archive} errorId="backup-error" />
            <Feedback action={recovery} errorId="backup-error" />
            <div className="stack">
              <h3 className="kr-card-title">数据工具</h3>
              <p className="kr-caption">仅修复本机仍有原件的中国银行 PDF 交易描述。严格匹配原账单、日期、金额、卡号及来源行；不明确的交易跳过。交易标识、备注与复核决定保留。</p>
              <button className="kr-button" data-size="compact" type="button" disabled={state.demoMode || repair.busy} aria-busy={repair.busy} onClick={() => void repairDescriptions()}>
                {repair.busy ? '正在修复中国银行交易描述…' : '从原始文件修复中国银行交易描述'}
              </button>
            </div>
            {!state.demoMode && <Feedback action={repair} />}
            {!state.demoMode && <Feedback action={files} />}
            {!state.demoMode && archiveFiles ? <RawFileManagement files={archiveFiles.files} downloadOriginal={downloadOriginal} changeExternal={changeExternal} /> : null}
            {!state.demoMode && usage ? (
              <p className="kr-caption">
                本地存储占用约 {(usage.usage / 1024 / 1024).toFixed(2)} MB / 配额 {(usage.quota / 1024 / 1024).toFixed(0)} MB
              </p>
            ) : null}
            <p className="kr-caption">浏览器存储容量有限且可能被清理；重要原始文件请另外在个人文件夹中归档保存。</p>
          </div>
        </div>

        <div className="kr-panel">
          <div className="card-head">
            <div>
              <h2 className="kr-section-heading">清空数据</h2>
              <p>此操作不可撤销，请先导出备份</p>
            </div>
          </div>
          <div className="card-pad stack">
            <button
              className="kr-button" data-variant="danger"
              type="button"
              data-testid="clear-real" disabled={state.demoMode || clear.busy}
              onClick={() => setConfirmation({ kind: 'clear', includeDemo: false })}
            >
              清空真实数据
            </button>
            <button className="kr-button" data-variant="danger" type="button" disabled={state.demoMode || clear.busy}
              onClick={() => setConfirmation({ kind: 'clear', includeDemo: true })}>
              清空全部数据
            </button>
            {state.demoMode && <p className="kr-caption">请先关闭演示模式，再清空本机真实账本。</p>}
            <Feedback action={clear} />
          </div>
        </div>
      </div>

      <div className="kr-panel">
        <div className="card-head">
          <div>
            <h2 className="kr-section-heading">支持的账单格式</h2>
            <p>第一阶段范围（来自 parser registry，共 {parserCatalog().length} 个解析器）</p>
          </div>
        </div>
        <TableRegion label="支持的账单格式">
          <table className="kr-table" data-testid="supported-parsers">
            <thead>
              <tr>
                <th scope="col">银行</th>
                <th scope="col">文件类型</th>
                <th scope="col">解析器</th>
                <th scope="col">方向依据</th>
              </tr>
            </thead>
            <tbody>
              {parserCatalog().map((entry) => (
                <tr key={entry.id} data-testid={`parser-row-${entry.id}`}>
                  <td>{entry.bankName}</td>
                  <td>
                    {entry.fileTypeLabel} <span className="kr-mono">({entry.sourceTypes.join(', ')})</span>
                  </td>
                  <td className="kr-mono">{entry.id}</td>
                  <td>{entry.directionBasis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
        <div className="card-pad">
          <p className="kr-caption">
            其他银行暂时不会被猜测识别：无法匹配时会明确标记为「无法识别」，而不是尝试用通用正则硬解析。
          </p>
        </div>
      </div>
    </>
  )
}
