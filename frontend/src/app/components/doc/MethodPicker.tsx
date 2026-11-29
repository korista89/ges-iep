'use client'

import React from 'react'
import { TEACHING_METHODS } from './constants'
import { Inp } from './shared'

// 저장값 호환: 쉼표 나열 문자열에서 교수법 체크 항목과 덧붙임 1줄을 분리·조립한다.
// 예: "직접교수, 모델링, 시각적 촉구 / 덧붙임: 사진 순서표 제공"
export function parseMethods(value: string): { selected: string[]; note: string } {
  const raw = (value || '').trim()
  if (!raw) return { selected: [], note: '' }

  const [head, ...rest] = raw.split(/\s*\/\s*덧붙임:\s*/)
  const extraFromTag = rest.join(' / 덧붙임: ').trim()
  const tokens = head
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)

  const methodSet = new Set<string>(TEACHING_METHODS)
  const selected: string[] = []
  const unknown: string[] = []

  for (const token of tokens) {
    if (methodSet.has(token)) {
      if (!selected.includes(token)) selected.push(token)
    } else {
      unknown.push(token)
    }
  }

  const note = [unknown.join(', '), extraFromTag].filter(Boolean).join(' · ')
  return { selected, note }
}

export function formatMethods(selected: string[], note: string): string {
  const ordered = TEACHING_METHODS.filter(m => selected.includes(m))
  const cleanNote = note.trim()
  if (!ordered.length) return cleanNote
  if (!cleanNote) return ordered.join(', ')
  return `${ordered.join(', ')} / 덧붙임: ${cleanNote}`
}

// 규칙 5: 방법 칸 — 교수법 체크 목록 + 덧붙임 입력 1줄
export default function MethodPicker({
  value,
  onChange,
  hint,
  edit = true,
  readOnly = false,
  onCopy,
  canCopy = true,
}: {
  value: string
  onChange: (v: string) => void
  hint?: string
  edit?: boolean
  readOnly?: boolean
  onCopy?: () => void
  canCopy?: boolean
}) {
  const text = value || ''
  if (!edit) {
    return <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{text}</div>
  }

  const { selected, note } = parseMethods(text)

  function toggleMethod(method: string) {
    if (readOnly) return
    const next = selected.includes(method) ? selected.filter(m => m !== method) : [...selected, method]
    onChange(formatMethods(next, note))
  }

  function updateNote(nextNote: string) {
    if (readOnly) return
    onChange(formatMethods(selected, nextNote))
  }

  return (
    <div>
      {hint && (
        <div className="no-print" style={{ fontSize: '0.74rem', color: '#64748b', marginBottom: 4 }}>
          {hint}
        </div>
      )}
      <div
        className="no-print"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px 10px',
          marginBottom: 6,
          padding: '5px 6px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 5,
        }}
      >
        {TEACHING_METHODS.map(method => {
          const checked = selected.includes(method)
          return (
            <label
              key={method}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '8.5pt',
                marginBottom: 0,
                cursor: readOnly ? 'default' : 'pointer',
                color: checked ? '#0f172a' : '#475569',
                fontWeight: checked ? 700 : 400,
              }}
            >
              <input
                type="checkbox"
                disabled={readOnly}
                checked={checked}
                onChange={() => toggleMethod(method)}
                style={{ width: 'auto', display: 'inline-block', margin: 0 }}
              />
              {method}
            </label>
          )
        })}
      </div>
      <div className="no-print" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <Inp
          value={note}
          onChange={updateNote}
          readOnly={readOnly}
          placeholder="덧붙임 1줄 (예: 사진 순서표·타이머·쉬기 카드 병행)"
          ariaLabel="지도 방법 덧붙임"
        />
        {onCopy && (
          <button
            type="button"
            disabled={!canCopy || !text.trim()}
            onClick={onCopy}
            style={{
              fontSize: '0.76rem',
              padding: '3px 8px',
              margin: 0,
              whiteSpace: 'nowrap',
              border: '1px solid #334155',
              borderRadius: 4,
              background: '#fff',
              color: '#0f172a',
              fontWeight: 600,
            }}
          >
            나이스 복사
          </button>
        )}
      </div>
      {text && (
        <div className="no-print" style={{ fontSize: '0.75rem', color: '#334155', marginTop: 4 }}>
          저장 모양: {text}
        </div>
      )}
    </div>
  )
}
