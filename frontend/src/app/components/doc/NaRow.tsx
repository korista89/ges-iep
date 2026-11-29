'use client'

import React from 'react'
import { NOT_APPLICABLE } from './constants'
import { getBank, type BankGroup } from './docBank'
import { Inp, SentencePicker } from './shared'

// 규칙 7: 선택 칸(특이사항·보호자 의견 등)
// - "□ 해당 없음" 체크박스 + 입력칸
// - 입력칸 placeholder: "해당 있을 때만(눌러서 예시 고르기)"
// - 드롭다운 금지: 접이식 SentencePicker(체크 목록)로 예시 선택
export default function NaRow({
  value,
  onChange,
  hint,
  bankKey,
  groups,
  edit = true,
  readOnly = false,
  placeholder = '해당 있을 때만(눌러서 예시 고르기)',
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  hint?: string
  bankKey?: string
  groups?: BankGroup[]
  edit?: boolean
  readOnly?: boolean
  placeholder?: string
  ariaLabel?: string
}) {
  const text = value || ''
  const isNa = text.trim() === NOT_APPLICABLE

  if (!edit) {
    return <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{text || NOT_APPLICABLE}</div>
  }

  const pickerGroups = groups || getBank(bankKey)

  return (
    <div>
      {hint && (
        <div className="no-print" style={{ fontSize: '0.74rem', color: '#64748b', marginBottom: 4 }}>
          {hint}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <label
          className="no-print"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: '8.5pt',
            whiteSpace: 'nowrap',
            color: '#475569',
            marginBottom: 0,
            cursor: readOnly ? 'default' : 'pointer',
          }}
        >
          <input
            type="checkbox"
            disabled={readOnly}
            checked={isNa}
            onChange={() => onChange(isNa ? '' : NOT_APPLICABLE)}
            style={{ width: 'auto', display: 'inline-block', margin: 0 }}
          />
          {NOT_APPLICABLE}
        </label>
        {isNa ? (
          <span style={{ fontSize: '9.5pt', color: '#334155' }}>{NOT_APPLICABLE}</span>
        ) : (
          <div style={{ flex: 1, minWidth: 200 }}>
            <Inp
              value={text}
              onChange={onChange}
              readOnly={readOnly}
              placeholder={placeholder}
              ariaLabel={ariaLabel}
            />
          </div>
        )}
      </div>
      {!isNa && pickerGroups.length > 0 && (
        <SentencePicker
          value={text}
          onChange={onChange}
          groups={pickerGroups}
          sep=", "
          disabled={readOnly}
          summaryLabel="＋ 예시 고르기"
        />
      )}
    </div>
  )
}
