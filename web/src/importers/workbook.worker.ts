import { detectLegacyAdapter } from './legacyImport'
import type { WorkbookResult } from './parseUploadedWorkbook'

self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    self.postMessage({ parsed: await detectLegacyAdapter(event.data) } satisfies WorkbookResult)
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : '工作簿解析失败。' } satisfies WorkbookResult)
  }
}
