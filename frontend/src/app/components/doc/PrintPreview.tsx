'use client'

// PBSTeam target-behavior/print/page.tsx에서 복사·적용한 A4 쪽수 측정·미리보기·인쇄·HWPX 저장 컴포넌트.
// A4(210×297mm, 여백 12mm → 내용 703×1032px, 96dpi) 기준으로 행 단위로 쪽을 나눠 미리보기를 보여 준다.
import React, { useEffect, useState } from 'react'
import { downloadHwpxFromDom } from '../../lib/hwpx'

const PAGE = 1032 // A4 297mm - 상하 여백 24mm, 96dpi
const CONTENT_W = 703 // A4 210mm - 좌우 여백 24mm
const FONT = "'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif"

function paginate(root: HTMLElement, top0: number): number[] {
  const atoms: { top: number; bottom: number; forced: boolean }[] = []
  let forced = false
  const walk = (el: Element) => {
    if (el.tagName === 'COLGROUP' || el.tagName === 'COL') return
    if (el.classList?.contains('no-print')) return
    const style = getComputedStyle(el)
    if (style.breakBefore === 'page' || (el as HTMLElement).dataset?.pageBreak === 'true') forced = true
    const rect = el.getBoundingClientRect()
    const kids = Array.from(el.children)
    if (el.tagName === 'TR' || !kids.length || (!el.querySelector('tr') && rect.height <= PAGE)) {
      if (rect.height > 0) {
        atoms.push({ top: rect.top - top0, bottom: rect.bottom - top0, forced })
        forced = false
      }
      return
    }
    kids.forEach(walk)
  }
  Array.from(root.children).forEach(walk)
  const starts = [0]
  for (const a of atoms) {
    let s = starts[starts.length - 1]
    if (a.forced && a.top > s) {
      starts.push(a.top)
      continue
    }
    if (a.bottom - s <= PAGE) continue
    if (a.top > s) {
      starts.push(a.top)
      s = a.top
    }
    while (a.bottom - s > PAGE) {
      s += PAGE
      starts.push(s)
    }
  }
  return starts
}

export default function PrintPreview({
  open,
  title,
  filename,
  pageLimit,
  onClose,
  onAuditPrint,
  onAuditHwpx,
  onDone,
  children,
}: {
  open: boolean
  title: string
  filename: string
  pageLimit?: number
  onClose: () => void
  onAuditPrint?: () => Promise<void>
  onAuditHwpx?: () => Promise<void>
  onDone?: (msg: string) => void
  children: React.ReactNode
}) {
  const [src, setSrc] = useState<HTMLDivElement | null>(null)
  const [pages, setPages] = useState<number[]>([0])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !src) return
    let alive = true
    const run = () => {
      if (!alive || !src) return
      const top0 = src.getBoundingClientRect().top
      setPages(paginate(src, top0))
    }
    document.fonts?.ready?.then(run).catch(run)
    const ro = new ResizeObserver(run)
    ro.observe(src)
    run()
    return () => {
      alive = false
      ro.disconnect()
    }
  }, [open, src, children])

  if (!open) return null

  const srcHeight = src?.getBoundingClientRect().height || PAGE
  const overLimit = typeof pageLimit === 'number' && pages.length > pageLimit

  async function handlePrint() {
    setBusy(true)
    try {
      if (onAuditPrint) await onAuditPrint()
      window.print()
    } finally {
      setBusy(false)
    }
  }

  async function handleHwpx() {
    if (!src) return
    setBusy(true)
    try {
      if (onAuditHwpx) await onAuditHwpx()
      await downloadHwpxFromDom(src, filename, title)
      onDone?.('HWPX 파일을 저장했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ marginTop: 16 }}>
      <div
        className="no-print"
        style={{
          background: '#e2e8f0',
          borderRadius: 12,
          padding: '14px 16px',
          border: '1px solid #cbd5e1',
        }}
      >
        <div
          style={{
            maxWidth: 794,
            margin: '0 auto 10px',
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontWeight: 700, color: overLimit ? '#b91c1c' : '#0f172a', fontSize: '0.95rem' }} data-preview-pages={pages.length}>
            A4 미리보기 · 예상 {pages.length}쪽
            {overLimit ? ` (${pageLimit}쪽을 넘습니다. 내용을 줄여 주세요.)` : ''}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="primary" disabled={busy} onClick={() => void handlePrint()}>
              인쇄 / PDF 저장
            </button>
            <button type="button" disabled={busy || !src} onClick={() => void handleHwpx()}>
              한글(HWPX) 저장
            </button>
            <button type="button" onClick={onClose}>
              미리보기 닫기
            </button>
          </div>
        </div>

        {/* 쪽별 A4 시뮬레이션 카드 */}
        {pages.map((y, i) => (
          <div
            key={i}
            style={{
              width: 'min(100%, 794px)',
              minHeight: 360,
              height: 1123,
              margin: '0 auto 12px',
              background: '#fff',
              boxShadow: '0 2px 10px rgba(0,0,0,0.14)',
              padding: 45,
              boxSizing: 'border-box',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ height: Math.max(0, (pages[i + 1] ?? srcHeight) - y), overflow: 'hidden' }}>
              <div style={{ width: CONTENT_W, marginTop: -y, display: 'flow-root', color: '#000', fontFamily: FONT }}>
                {children}
              </div>
            </div>
            <div
              style={{
                position: 'absolute',
                bottom: 14,
                left: 0,
                right: 0,
                textAlign: 'center',
                fontSize: 11,
                color: '#64748b',
              }}
            >
              {i + 1} / {pages.length}쪽
            </div>
          </div>
        ))}
      </div>

      {/* 실제 인쇄 및 HWPX 추출용 원본 (화면에서는 오프스크린, 인쇄 시에만 표시) */}
      <div
        ref={setSrc}
        className="print-src print-sheet"
        style={{
          width: CONTENT_W,
          display: 'flow-root',
          background: '#fff',
          color: '#000',
          fontFamily: FONT,
        }}
      >
        {children}
      </div>
    </div>
  )
}
