import { useEffect, useState } from 'react'

/** Clamp immediately after rows shrink; retain the valid page for later changes. */
export function usePagination(total: number, resetKey: unknown, initialSize = 100) {
  const [page, setPage] = useState(0)
  const [pageSize, setSize] = useState(initialSize)
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  useEffect(() => setPage(current => Math.min(current, pageCount - 1)), [pageCount])
  useEffect(() => setPage(0), [resetKey])
  return { page: currentPage, pageSize, pageCount, total,
    setPage, setPageSize: (size: number) => { setSize(size); setPage(0) },
    start: currentPage * pageSize, end: Math.min((currentPage + 1) * pageSize, total) }
}

export function Pagination({ label, pagination, unit = '笔' }: {
  label: string; unit?: string; pagination: ReturnType<typeof usePagination>
}) {
  const { page, pageSize, pageCount, total, start, end, setPage, setPageSize } = pagination
  return (
    <nav className="kr-pagination" aria-label={`${label}分页`}>
      <span aria-live="polite">
        {total ? start + 1 : 0}–{end} / {total.toLocaleString('en-US')}
      </span>
      <div className="kr-actions">
        <label className="kr-actions row-tight">
          每页
          <select className="kr-select" data-size="compact" aria-label={`${label}每页${unit}数`} value={pageSize} onChange={event => setPageSize(Number(event.target.value))}>
            {[50, 100, 200].map(size => <option value={size} key={size}>{size}</option>)}
          </select>
          {unit}
        </label>
        <button className="kr-button" data-size="compact" type="button" disabled={page === 0} onClick={() => setPage(0)}>首页</button>
        <button className="kr-button" data-size="compact" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>上一页</button>
        <span>第 {page + 1} / {pageCount} 页 · 共 {total.toLocaleString('en-US')} {unit}</span>
        <button className="kr-button" data-size="compact" type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>下一页</button>
        <button className="kr-button" data-size="compact" type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(pageCount - 1)}>末页</button>
      </div>
    </nav>
  )
}
