'use client'

import React from 'react'
import { WRITER_META, type WriterRole } from './constants'

export function writerMark(role: WriterRole) {
  return <span style={{ marginRight: 3 }}>{WRITER_META[role].symbol}</span>
}

export function roleOpacity(edit: boolean, focus: WriterRole | null, role: WriterRole): React.CSSProperties {
  return { opacity: edit && focus && focus !== role ? 0.32 : 1, transition: 'opacity 120ms ease' }
}

// 규칙 3: 제목 아래 작성자 범례 칩(■ ▲ ●). 문서에 해당 역할이 없으면 그 칩은 빼고 넣지 않는다.
export default function RoleLegend({
  roles,
  edit = true,
  focus = null,
  onFocus,
}: {
  roles: readonly WriterRole[]
  edit?: boolean
  focus?: WriterRole | null
  onFocus?: (role: WriterRole | null) => void
}) {
  if (!roles.length) return null
  return (
    <div
      style={{
        textAlign: 'center',
        fontSize: '8.5pt',
        marginBottom: 10,
        display: 'flex',
        justifyContent: 'center',
        gap: 6,
        flexWrap: 'wrap',
      }}
    >
      {roles.map(role => {
        const meta = WRITER_META[role]
        const active = focus === role
        if (edit && onFocus) {
          return (
            <button
              key={role}
              type="button"
              aria-pressed={active}
              onClick={() => onFocus(active ? null : role)}
              style={{
                fontSize: '8.5pt',
                padding: '2px 10px',
                margin: 0,
                borderRadius: 12,
                cursor: 'pointer',
                border: '1px solid #94a3b8',
                background: active ? '#0f172a' : '#fff',
                color: active ? '#fff' : '#0f172a',
                fontWeight: active ? 700 : 500,
              }}
            >
              {meta.symbol} {meta.label}
              {active ? ' (내 칸만 보기 중)' : ''}
            </button>
          )
        }
        return (
          <span key={role} style={{ margin: '0 6px', color: '#111827' }}>
            {meta.symbol} {meta.label}
          </span>
        )
      })}
    </div>
  )
}
