'use client'

// PBSTeam target-behavior/shared.tsx · Steps.tsx에서 복사·적용한 문서 공용 요소.
// 작성 화면과 인쇄 화면이 같은 표 스타일(검은 실선·회색 머리칸·맑은 고딕 9.5pt)을 쓴다.
import React from 'react'
import type { BankGroup } from './docBank'

export const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10)

export const kDate = (iso?: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y && m && d ? `${+y}. ${+m}. ${+d}.` : iso
}

export const sheetBox: React.CSSProperties = {
  background: '#fff',
  border: '2px solid #b91c1c',
  borderRadius: 12,
  padding: '18px 20px',
  color: '#000',
  fontFamily: "'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif",
  overflowX: 'auto',
}

export const docTitleStyle: React.CSSProperties = {
  textAlign: 'center',
  fontSize: '15.5pt',
  fontWeight: 700,
  margin: '0 0 6px',
  letterSpacing: 1,
  color: '#000',
}

export const docTableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  tableLayout: 'fixed',
  color: '#000',
  background: '#fff',
}

export const thBase: React.CSSProperties = {
  border: '1px solid #000',
  background: '#f2f2f2',
  fontWeight: 700,
  padding: '6px 7px',
  textAlign: 'center',
  verticalAlign: 'middle',
  fontSize: '9.5pt',
  whiteSpace: 'pre-line',
  lineHeight: 1.4,
  WebkitPrintColorAdjust: 'exact',
  printColorAdjust: 'exact',
}

export const tdBase: React.CSSProperties = {
  border: '1px solid #000',
  padding: '5px 7px',
  verticalAlign: 'top',
  fontSize: '9.5pt',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  lineHeight: 1.55,
}

export const tdEdit: React.CSSProperties = {
  ...tdBase,
  padding: '5px 6px',
  whiteSpace: 'normal',
}

export const noSplit: React.CSSProperties = {
  breakInside: 'avoid',
  pageBreakInside: 'avoid',
}

export const cellBox: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  font: 'inherit',
  fontSize: '9.5pt',
  padding: '4px 6px',
  border: '1px dashed #93c5fd',
  background: '#f8fbff',
  borderRadius: 4,
  color: '#0f172a',
}

export function Inp({
  value,
  onChange,
  type = 'text',
  placeholder,
  width,
  readOnly,
  maxLength,
  inputMode,
  required,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  type?: string
  placeholder?: string
  width?: number | string
  readOnly?: boolean
  maxLength?: number
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  required?: boolean
  ariaLabel?: string
}) {
  return (
    <input
      type={type}
      value={value || ''}
      placeholder={placeholder}
      readOnly={readOnly}
      maxLength={maxLength}
      inputMode={inputMode}
      required={required}
      aria-label={ariaLabel}
      onChange={e => onChange(e.target.value)}
      style={{
        ...cellBox,
        ...(readOnly ? { background: '#f8fafc', borderColor: '#cbd5e1' } : {}),
        ...(width ? { width } : {}),
      }}
    />
  )
}

export function Area({
  value,
  onChange,
  placeholder,
  rows = 2,
  readOnly,
  maxLength,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  readOnly?: boolean
  maxLength?: number
  ariaLabel?: string
}) {
  const lineCount = Math.max(rows, (value || '').split('\n').length + 1)
  return (
    <textarea
      value={value || ''}
      placeholder={placeholder}
      readOnly={readOnly}
      maxLength={maxLength}
      aria-label={ariaLabel}
      onChange={e => onChange(e.target.value)}
      rows={lineCount}
      style={
        {
          ...cellBox,
          ...(readOnly ? { background: '#f8fafc', borderColor: '#cbd5e1' } : {}),
          height: 'auto',
          minHeight: `${rows * 1.65 + 0.8}em`,
          resize: 'vertical',
          lineHeight: 1.6,
          fieldSizing: 'content',
        } as React.CSSProperties
      }
    />
  )
}

export function Sel({
  value,
  onChange,
  options,
  disabled,
  placeholder = '선택',
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  options: readonly string[]
  disabled?: boolean
  placeholder?: string
  ariaLabel?: string
}) {
  return (
    <select
      value={value || ''}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={e => onChange(e.target.value)}
      style={cellBox}
    >
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
}

// 예시 문장 고르기(체크 목록, 드롭다운 금지). 체크하면 칸에 들어가고 끄면 빠진다.
export function SentencePicker({
  value,
  onChange,
  groups,
  sep = '\n',
  prefix = '',
  isOn,
  onToggle,
  disabled,
  summaryLabel = '＋ 예시 문장 고르기',
}: {
  value: string
  onChange: (v: string) => void
  groups: BankGroup[]
  sep?: string
  prefix?: string
  isOn?: (t: string) => boolean
  onToggle?: (t: string) => void
  disabled?: boolean
  summaryLabel?: string
}) {
  if (!groups.length) return null
  const text = value || ''
  const has = isOn || ((t: string) => text.includes(t))
  const toggle =
    onToggle ||
    ((t: string) => {
      if (disabled) return
      if (has(t)) {
        const next = text
          .replace(prefix && text.includes(prefix + t) ? prefix + t : t, '')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/ *\n */g, '\n')
          .replace(/\n{2,}/g, '\n')
          .trim()
        onChange(next)
      } else {
        onChange([text.trimEnd(), prefix + t].filter(Boolean).join(sep))
      }
    })
  const count = groups.reduce((k, g) => k + g.items.filter(has).length, 0)
  return (
    <details className="no-print" style={{ marginTop: 4, fontSize: '8.5pt' }}>
      <summary style={{ cursor: 'pointer', color: '#4338ca', fontWeight: 700, userSelect: 'none' }}>
        {summaryLabel}
        {count ? ` (${count}개 넣음)` : ''}
      </summary>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '4px 14px',
          padding: '6px 4px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 6,
          marginTop: 4,
        }}
      >
        {groups.map(g => (
          <div key={g.group}>
            <div style={{ fontWeight: 700, color: '#334155', margin: '3px 0 2px', fontSize: '8pt' }}>
              {g.group}
            </div>
            {g.items.map(t => (
              <label
                key={t}
                style={{
                  display: 'flex',
                  gap: 5,
                  alignItems: 'flex-start',
                  cursor: disabled ? 'default' : 'pointer',
                  lineHeight: 1.45,
                  padding: '2px 0',
                  marginBottom: 0,
                  fontSize: '8.5pt',
                }}
              >
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={has(t)}
                  onChange={() => toggle(t)}
                  style={{ marginTop: 2, width: 'auto', display: 'inline-block' }}
                />
                <span style={{ color: has(t) ? '#0f172a' : '#475569' }}>{t}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </details>
  )
}

// AI 결과 반영: '빈 칸에만 반영' 또는 '덧붙이기'만 허용한다(자동 덮어쓰기·자동 저장 금지).
export type ApplyMode = 'empty' | 'append'

export function mergeInto(
  base: Record<string, string>,
  add: Record<string, string>,
  mode: ApplyMode,
): Record<string, string> {
  const next = { ...base }
  for (const [k, v] of Object.entries(add)) {
    const clean = (v || '').trim()
    if (!clean) continue
    const cur = (next[k] || '').trim()
    if (!cur) next[k] = clean
    else if (mode === 'append') {
      const existingLines = cur.split('\n').map(line => line.trim())
      const extraLines = clean.split('\n').filter(line => !existingLines.includes(line.trim()))
      if (extraLines.length) next[k] = `${cur}\n${extraLines.join('\n')}`
    }
  }
  return next
}

export function AIBox({
  title = '관찰 근거 기반 AI 초안',
  sections,
  messages,
  loading,
  disabled,
  onApply,
  onClose,
}: {
  title?: string
  sections: { key: string; label: string; items: string[] }[]
  messages?: Record<string, string>
  loading?: boolean
  disabled?: boolean
  onApply: (mode: ApplyMode) => void
  onClose?: () => void
}) {
  if (loading) {
    return (
      <div className="no-print" style={{ padding: 12, color: '#6d28d9', fontWeight: 700, fontSize: '0.88rem' }}>
        AI가 입력된 관찰·시행 근거를 정리하고 있습니다…
      </div>
    )
  }
  const hasAnyItem = sections.some(s => s.items.length > 0)
  const hasAnyMsg = messages && Object.values(messages).some(Boolean)
  if (!hasAnyItem && !hasAnyMsg) return null

  return (
    <div
      className="no-print"
      style={{
        marginTop: 10,
        marginBottom: 12,
        background: '#faf5ff',
        border: '1px solid #d8b4fe',
        borderRadius: 8,
        padding: '10px 14px',
        fontSize: '0.86rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <strong style={{ color: '#581c87' }}>{title}</strong>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {hasAnyItem && (
            <>
              <button type="button" className="primary" disabled={disabled} onClick={() => onApply('empty')}>
                빈 칸에만 반영
              </button>
              <button type="button" disabled={disabled} onClick={() => onApply('append')}>
                뒤에 덧붙이기
              </button>
            </>
          )}
          {onClose && (
            <button type="button" onClick={onClose}>
              닫기
            </button>
          )}
        </div>
      </div>
      {sections.map(sec => (
        <div key={sec.key} style={{ marginBottom: 6 }}>
          <div style={{ fontWeight: 700, color: '#3b0764', fontSize: '0.82rem' }}>{sec.label}</div>
          {messages?.[sec.key] && (
            <div style={{ color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 4, padding: '4px 8px', marginTop: 3 }}>
              {messages[sec.key]}
            </div>
          )}
          {sec.items.length > 0 && (
            <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
              {sec.items.map((item, idx) => (
                <li key={idx} style={{ marginBottom: 2 }}>
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 4 }}>
        반영한 뒤 관찰 사실과 대조해 &lsquo;~함.&rsquo;으로 다듬고 &lsquo;저장&rsquo;을 눌러야 기록됩니다.
      </div>
    </div>
  )
}

// 규칙 9: 앞 단계가 비어 있으면 표 위에 노란 안내 1줄만 띄우고 막지 않는다.
export function StageNotice({ message }: { message?: string }) {
  if (!message) return null
  return (
    <div
      className="no-print"
      role="status"
      style={{
        background: '#fffbeb',
        border: '1px solid #fde68a',
        borderRadius: 6,
        padding: '7px 12px',
        marginBottom: 10,
        fontSize: '0.84rem',
        color: '#92400e',
        lineHeight: 1.5,
      }}
    >
      안내: {message}
    </div>
  )
}

// 규칙 8: 표 아래 '※' 단서 1줄
export function FootNote({ text }: { text: string }) {
  return (
    <div style={{ fontSize: '8.2pt', color: '#334155', marginTop: 6, lineHeight: 1.5 }}>
      ※ {text.replace(/^※\s*/, '')}
    </div>
  )
}
