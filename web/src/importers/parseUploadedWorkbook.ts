import { detectLegacyAdapter, LegacyFormatError } from './legacyImport'

export type WorkbookResult = { parsed: Awaited<ReturnType<typeof detectLegacyAdapter>> } | { error: string }

/** The caller owns the freshly hashed upload. Only its bytes cross the worker boundary. */
export async function parseUploadedWorkbook(buffer: ArrayBuffer) {
  if (buffer.byteLength < 512 * 1024 || typeof Worker === 'undefined') return detectLegacyAdapter(buffer)
  const worker = new Worker(new URL('./workbook.worker.ts', import.meta.url), { type: 'module' })
  try {
    const result = await new Promise<WorkbookResult>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkbookResult>) => resolve(event.data)
      worker.onerror = worker.onmessageerror = () => reject(new Error('无法读取工作簿，请重新选择文件后重试。'))
      worker.postMessage(buffer, [buffer])
    })
    if ('error' in result) throw new LegacyFormatError(result.error)
    return result.parsed
  } finally {
    worker.terminate()
  }
}
