'use client'

import React from 'react'
import { NEIS_LIMIT_UNKNOWN } from './constants'
import { getBank, type BankGroup } from './docBank'
import { Area, SentencePicker } from './shared'

// 규칙 4: 서술 칸
// - 칸 위에 회색 작은 글씨로 작성 힌트 1줄
// - 그 아래 자동으로 높이가 늘어나는 textarea
// - 칸 오른쪽 아래에 글자 수와 '나이스 복사' 버튼(제한 글자 수는 자료로 확인, 모르면 '확인 필요')
// - 그 아래 접이식 "▶ + 예시 문장 고르기"(체크하면 반영, 끄면 빠짐. 드롭다운 금지)
export default function HintArea({
  value,
  onChange,
  hint,
  bankKey,
  groups,
  edit = true,
  readOnly = false,
  rows = 2,
  placeholder,
  neisLimit,
  showCopy = true,
  canCopy = true,
  onCopy,
  maxLength,
  ariaLabel,
  extraPicker,
}: {
  value: string
  onChange: (v: string) => void
  hint?: string
  bankKey?: string
  groups?: BankGroup[]
  edit?: boolean
  readOnly?: boolean
  rows?: number
  placeholder?: string
  neisLimit?: number
  showCopy?: boolean
  canCopy?: boolean
  onCopy?: () => void
  maxLength?: number
  ariaLabel?: string
  extraPicker?: React.ReactNode
}) {
  const text = value || ''
  if (!edit) {
    return <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', minHeight: 20 }}>{text}</div>
  }

  const charCount = Array.from(text).length
  const overLimit = typeof neisLimit === 'number' && charCount > neisLimit
  const pickerGroups = groups || getBank(bankKey)

  return (
    <div>
      {hint && (
        <div className="no-print" style={{ fontSize: '0.74rem', color: '#64748b', marginBottom: 4, lineHeight: 1.4 }}>
          {hint}
        </div>
      )}
      <Area
        value={text}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        readOnly={readOnly}
        maxLength={maxLength}
        ariaLabel={ariaLabel}
      />
      <div
        className="no-print"
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: 8,
          marginTop: 4,
          flexWrap: 'wrap',
        }}
      >
        <small style={{ fontSize: '0.74rem', color: overLimit ? '#b91c1c' : '#64748b', fontWeight: overLimit ? 700 : 400 }}>
          {charCount}자 · 나이스 제한 {typeof neisLimit === 'number' ? `${neisLimit}자` : NEIS_LIMIT_UNKNOWN}
        </small>
        {showCopy && onCopy && (
          <button
            type="button"
            disabled={!canCopy || !text.trim()}
            onClick={onCopy}
            style={{
              fontSize: '0.76rem',
              padding: '2px 8px',
              margin: 0,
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
      {extraPicker}
      {pickerGroups.length > 0 && (
        <SentencePicker value={text} onChange={onChange} groups={pickerGroups} sep="\n" disabled={readOnly} />
      )}
    </div>
  )
}
