'use client'

import React from 'react'
import { getBank, type BankGroup } from './docBank'
import { cellBox, kDate, SentencePicker, today } from './shared'

export type TimelineItem = { date: string; content: string }

const DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/

export function parseTimelineText(text: string): TimelineItem[] {
  const lines = (text || '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
  if (!lines.length) return [{ date: '', content: '' }]
  return lines.map(line => {
    const match = line.match(DATE_PREFIX)
    if (match) return { date: match[1], content: match[2].trim() }
    return { date: '', content: line }
  })
}

export function formatTimelineText(rows: TimelineItem[]): string {
  return rows
    .filter(r => r.content.trim())
    .map(r => (r.date.trim() ? `${r.date.trim()} ${r.content.trim()}` : r.content.trim()))
    .join('\n')
}

// 규칙 6: 여러 줄 기록 칸(관찰 근거·협의 경위)
// [날짜 | 내용] 행 구조 + "+ 줄 추가" 버튼 + 선택적 예시 문장 고르기
export default function TimelineRows({
  rows,
  onChange,
  hint,
  bankKey,
  groups,
  edit = true,
  readOnly = false,
  placeholder = '관찰한 사실 또는 협의 내용 한 줄',
  maxRows = 12,
  extraGuide,
}: {
  rows: TimelineItem[]
  onChange: (next: TimelineItem[]) => void
  hint?: string
  bankKey?: string
  groups?: BankGroup[]
  edit?: boolean
  readOnly?: boolean
  placeholder?: string
  maxRows?: number
  extraGuide?: React.ReactNode
}) {
  const safeRows = rows.length ? rows : [{ date: '', content: '' }]

  if (!edit) {
    const filled = safeRows.filter(r => r.content.trim())
    if (!filled.length) return <div style={{ minHeight: 20 }} />
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {filled.map((r, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
            {r.date && (
              <span style={{ minWidth: 74, fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap' }}>
                {kDate(r.date)}
              </span>
            )}
            <span style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{r.content}</span>
          </div>
        ))}
      </div>
    )
  }

  const pickerGroups = groups || getBank(bankKey)

  function patchRow(index: number, patch: Partial<TimelineItem>) {
    onChange(safeRows.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function addRow() {
    if (readOnly || safeRows.length >= maxRows) return
    onChange([...safeRows, { date: today(), content: '' }])
  }

  function removeRow(index: number) {
    if (readOnly) return
    const next = safeRows.filter((_, i) => i !== index)
    onChange(next.length ? next : [{ date: '', content: '' }])
  }

  return (
    <div>
      {hint && (
        <div className="no-print" style={{ fontSize: '0.74rem', color: '#64748b', marginBottom: 4, lineHeight: 1.4 }}>
          {hint}
        </div>
      )}
      {extraGuide && <div className="no-print" style={{ marginBottom: 6 }}>{extraGuide}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {safeRows.map((row, idx) => (
          <div key={idx} style={{ display: 'flex', gap: 5, alignItems: 'flex-start' }}>
            <input
              type="date"
              value={row.date}
              readOnly={readOnly}
              disabled={readOnly}
              aria-label={`${idx + 1}번째 줄 날짜`}
              onChange={e => patchRow(idx, { date: e.target.value })}
              style={{
                ...cellBox,
                width: 132,
                flexShrink: 0,
                padding: '4px 5px',
                ...(readOnly ? { background: '#f8fafc', borderColor: '#cbd5e1' } : {}),
              }}
            />
            <textarea
              value={row.content}
              readOnly={readOnly}
              rows={Math.max(1, row.content.split('\n').length)}
              placeholder={placeholder}
              aria-label={`${idx + 1}번째 줄 내용`}
              onChange={e => patchRow(idx, { content: e.target.value })}
              style={
                {
                  ...cellBox,
                  flex: 1,
                  minWidth: 0,
                  height: 'auto',
                  minHeight: '2.2em',
                  resize: 'vertical',
                  lineHeight: 1.5,
                  fieldSizing: 'content',
                  ...(readOnly ? { background: '#f8fafc', borderColor: '#cbd5e1' } : {}),
                } as React.CSSProperties
              }
            />
            {!readOnly && safeRows.length > 1 && (
              <button
                type="button"
                aria-label={`${idx + 1}번째 줄 지우기`}
                onClick={() => removeRow(idx)}
                style={{
                  padding: '4px 8px',
                  margin: 0,
                  border: '1px solid #cbd5e1',
                  borderRadius: 4,
                  background: '#fff',
                  color: '#475569',
                  fontSize: '0.8rem',
                }}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      {!readOnly && (
        <div className="no-print" style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            disabled={safeRows.length >= maxRows}
            onClick={addRow}
            style={{
              padding: '3px 10px',
              margin: 0,
              fontSize: '0.8rem',
              border: '1px dashed #64748b',
              borderRadius: 4,
              background: '#f8fafc',
              color: '#1e293b',
            }}
          >
            + 줄 추가
          </button>
          <small style={{ color: '#64748b', fontSize: '0.74rem' }}>
            {safeRows.filter(r => r.content.trim()).length}건 기록됨 (최대 {maxRows}줄)
          </small>
        </div>
      )}
      {pickerGroups.length > 0 && (
        <SentencePicker
          value=""
          onChange={() => {}}
          groups={pickerGroups}
          disabled={readOnly}
          isOn={t => safeRows.some(r => r.content.trim() === t)}
          onToggle={t => {
            if (readOnly) return
            if (safeRows.some(r => r.content.trim() === t)) {
              const left = safeRows.filter(r => r.content.trim() !== t)
              onChange(left.length ? left : [{ date: '', content: '' }])
              return
            }
            const last = safeRows[safeRows.length - 1]
            if (last && !last.content.trim()) {
              onChange([...safeRows.slice(0, -1), { date: last.date || today(), content: t }])
            } else if (safeRows.length < maxRows) {
              onChange([...safeRows, { date: today(), content: t }])
            }
          }}
        />
      )}
    </div>
  )
}
