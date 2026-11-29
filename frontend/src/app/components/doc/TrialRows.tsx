'use client'

import React from 'react'
import { COMM_MODES, PROMPT_LEVELS, type CommMode } from './constants'
import { cellBox, kDate, tdBase, thBase, today } from './shared'

export type TrialMark = '' | 'O' | 'X'

export type TrialRow = {
  date: string
  trials: [TrialMark, TrialMark, TrialMark, TrialMark, TrialMark]
  promptLevel: number // 1 신체촉진 ~ 5 독립
  commMode: CommMode
  note?: string
}

export type TrialSummary = {
  sessions: number
  totalTrials: number
  successes: number
  rate: number | null // 0~100
  independentSessions: number
  independentRate: number | null
  avgPrompt: number | null
  status: '달성' | '진행중' | '촉진수정필요' | '기록없음'
  summarySentence: string
}

export function emptyTrialRow(): TrialRow {
  return {
    date: today(),
    trials: ['', '', '', '', ''],
    promptLevel: 3,
    commMode: '구어',
    note: '',
  }
}

export function summarizeTrials(rows: TrialRow[], criterionPct = 80): TrialSummary {
  const valid = rows.filter(r => r.trials.some(t => t === 'O' || t === 'X'))
  if (!valid.length) {
    return {
      sessions: 0,
      totalTrials: 0,
      successes: 0,
      rate: null,
      independentSessions: 0,
      independentRate: null,
      avgPrompt: null,
      status: '기록없음',
      summarySentence: '아직 기록된 시행이 없습니다.',
    }
  }

  let totalTrials = 0
  let successes = 0
  let promptSum = 0
  let independentSessions = 0

  for (const r of valid) {
    const marks = r.trials.filter(t => t === 'O' || t === 'X')
    totalTrials += marks.length
    successes += marks.filter(t => t === 'O').length
    promptSum += Number(r.promptLevel) || 3
    if (Number(r.promptLevel) === 5) independentSessions += 1
  }

  const rate = totalTrials ? Math.round((successes / totalTrials) * 100) : null
  const independentRate = Math.round((independentSessions / valid.length) * 100)
  const avgPrompt = Math.round((promptSum / valid.length) * 10) / 10

  // 성취 상태 자동 판정:
  // - 달성: 달성률 >= 목표준거(%)
  // - 촉진수정필요: 달성률 < 50% 또는 (3회기 이상 누적 + 달성률 < 60% + 평균 촉진수준 <= 2.5)
  // - 진행중: 그 외
  let status: TrialSummary['status'] = '진행중'
  if (rate !== null && rate >= criterionPct) {
    status = '달성'
  } else if (rate !== null && (rate < 50 || (valid.length >= 3 && rate < 60 && avgPrompt <= 2.5))) {
    status = '촉진수정필요'
  }

  const promptName = PROMPT_LEVELS.find(p => p.level === Math.round(avgPrompt))?.label || `${avgPrompt}단계`
  const modes = [...new Set(valid.map(v => v.commMode).filter(Boolean))].join('·')
  const summarySentence = `총 ${valid.length}일(${totalTrials}회 시행) 중 ${successes}회 성공(달성률 ${rate}%), 평균 촉진 ${promptName}, 의사소통 방식 ${modes} — 성취 상태: ${status}.`

  return {
    sessions: valid.length,
    totalTrials,
    successes,
    rate,
    independentSessions,
    independentRate,
    avgPrompt,
    status,
    summarySentence,
  }
}

const STATUS_STYLE: Record<TrialSummary['status'], { bg: string; fg: string; border: string }> = {
  달성: { bg: '#dcfce7', fg: '#166534', border: '#86efac' },
  진행중: { bg: '#e0f2fe', fg: '#075985', border: '#7dd3fc' },
  촉진수정필요: { bg: '#fee2e2', fg: '#991b1b', border: '#fca5a5' },
  기록없음: { bg: '#f1f5f9', fg: '#475569', border: '#cbd5e1' },
}

const CYCLE: TrialMark[] = ['', 'O', 'X']
const printExact: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }

// 규칙 6: 시행기록 표 [날짜 | T1~T5 O/X | 촉진수준 1~5 | 의사소통 방식] + "+ 줄 추가" + 아래 달성률·성취 상태 자동 계산
export default function TrialRows({
  rows,
  onChange,
  criterionPct = 80,
  edit = true,
  readOnly = false,
}: {
  rows: TrialRow[]
  onChange: (next: TrialRow[]) => void
  criterionPct?: number
  edit?: boolean
  readOnly?: boolean
}) {
  const safeRows = rows.length ? rows : [emptyTrialRow()]
  const summary = summarizeTrials(safeRows, criterionPct)
  const badge = STATUS_STYLE[summary.status]

  function patchRow(index: number, patch: Partial<TrialRow>) {
    onChange(safeRows.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function cycleTrial(rowIdx: number, trialIdx: number) {
    if (readOnly || !edit) return
    const current = safeRows[rowIdx].trials[trialIdx]
    const nextMark = CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length]
    const nextTrials = [...safeRows[rowIdx].trials] as TrialRow['trials']
    nextTrials[trialIdx] = nextMark
    patchRow(rowIdx, { trials: nextTrials })
  }

  function addRow() {
    if (readOnly) return
    const last = safeRows[safeRows.length - 1]
    onChange([
      ...safeRows,
      {
        date: today(),
        trials: ['', '', '', '', ''],
        promptLevel: last?.promptLevel ?? 3,
        commMode: last?.commMode ?? '구어',
        note: '',
      },
    ])
  }

  function removeRow(index: number) {
    if (readOnly) return
    const next = safeRows.filter((_, i) => i !== index)
    onChange(next.length ? next : [emptyTrialRow()])
  }

  const thMini: React.CSSProperties = { ...thBase, padding: '4px 5px', fontSize: '8.5pt' }
  const tdMini: React.CSSProperties = { ...tdBase, padding: '4px 5px', fontSize: '8.5pt', textAlign: 'center', verticalAlign: 'middle' }

  const chartSessions = safeRows
    .map(r => {
      const marks = r.trials.filter(t => t === 'O' || t === 'X')
      const pct = marks.length ? Math.round((marks.filter(t => t === 'O').length / marks.length) * 100) : null
      return { date: r.date, pct, promptLevel: r.promptLevel }
    })
    .filter(item => item.pct !== null)

  return (
    <div>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: edit ? '16%' : '15%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '19%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: edit ? '12%' : '17%' }} />
          {edit && !readOnly && <col style={{ width: '5%' }} />}
        </colgroup>
        <thead>
          <tr>
            <th style={thMini}>날짜</th>
            <th style={thMini}>T1</th>
            <th style={thMini}>T2</th>
            <th style={thMini}>T3</th>
            <th style={thMini}>T4</th>
            <th style={thMini}>T5</th>
            <th style={thMini}>촉진 수준 (1~5)</th>
            <th style={thMini}>의사소통 방식</th>
            <th style={thMini}>달성률</th>
            {edit && !readOnly && <th style={thMini} className="no-print">삭제</th>}
          </tr>
        </thead>
        <tbody>
          {safeRows.map((row, rIdx) => {
            const marks = row.trials.filter(t => t === 'O' || t === 'X')
            const ok = marks.filter(t => t === 'O').length
            const pct = marks.length ? `${Math.round((ok / marks.length) * 100)}% (${ok}/${marks.length})` : '-'
            const promptLabel = PROMPT_LEVELS.find(p => p.level === row.promptLevel)?.label || String(row.promptLevel)
            return (
              <tr key={rIdx}>
                <td style={tdMini}>
                  {edit ? (
                    <input
                      type="date"
                      value={row.date}
                      disabled={readOnly}
                      aria-label={`${rIdx + 1}행 날짜`}
                      onChange={e => patchRow(rIdx, { date: e.target.value })}
                      style={{ ...cellBox, fontSize: '8.2pt', padding: '2px 3px' }}
                    />
                  ) : (
                    kDate(row.date)
                  )}
                </td>
                {row.trials.map((mark, tIdx) => (
                  <td key={tIdx} style={tdMini}>
                    {edit ? (
                      <button
                        type="button"
                        disabled={readOnly}
                        aria-label={`${rIdx + 1}행 T${tIdx + 1} 결과 ${mark || '빈칸'}`}
                        onClick={() => cycleTrial(rIdx, tIdx)}
                        style={{
                          width: '100%',
                          padding: '3px 0',
                          margin: 0,
                          fontWeight: 800,
                          fontSize: '9pt',
                          borderRadius: 4,
                          border: '1px solid #94a3b8',
                          background: mark === 'O' ? '#dbeafe' : mark === 'X' ? '#fee2e2' : '#fff',
                          color: mark === 'O' ? '#1d4ed8' : mark === 'X' ? '#b91c1c' : '#94a3b8',
                        }}
                      >
                        {mark || '·'}
                      </button>
                    ) : (
                      <span style={{ fontWeight: 700, color: mark === 'O' ? '#1d4ed8' : mark === 'X' ? '#b91c1c' : '#64748b' }}>
                        {mark || '-'}
                      </span>
                    )}
                  </td>
                ))}
                <td style={tdMini}>
                  {edit ? (
                    <select
                      value={String(row.promptLevel)}
                      disabled={readOnly}
                      aria-label={`${rIdx + 1}행 촉진 수준`}
                      onChange={e => patchRow(rIdx, { promptLevel: Number(e.target.value) })}
                      style={{ ...cellBox, fontSize: '8.2pt', padding: '2px 3px' }}
                    >
                      {PROMPT_LEVELS.map(p => (
                        <option key={p.level} value={p.level}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    promptLabel
                  )}
                </td>
                <td style={tdMini}>
                  {edit ? (
                    <select
                      value={row.commMode}
                      disabled={readOnly}
                      aria-label={`${rIdx + 1}행 의사소통 방식`}
                      onChange={e => patchRow(rIdx, { commMode: e.target.value as CommMode })}
                      style={{ ...cellBox, fontSize: '8.2pt', padding: '2px 3px' }}
                    >
                      {COMM_MODES.map(m => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    row.commMode
                  )}
                </td>
                <td style={{ ...tdMini, fontWeight: 700 }}>{pct}</td>
                {edit && !readOnly && (
                  <td style={tdMini} className="no-print">
                    {safeRows.length > 1 && (
                      <button
                        type="button"
                        aria-label={`${rIdx + 1}행 삭제`}
                        onClick={() => removeRow(rIdx)}
                        style={{ padding: '2px 5px', margin: 0, fontSize: '8pt', border: '1px solid #cbd5e1', background: '#fff' }}
                      >
                        ✕
                      </button>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>

      {edit && !readOnly && (
        <div className="no-print" style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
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
            T1~T5 칸을 누를 때마다 빈칸 → O → X 순서로 바뀝니다.
          </small>
        </div>
      )}

      {/* 표 아래 자동 계산 요약(달성률 · 독립 반응 비율 · 평균 촉진 · 성취 상태) */}
      <div
        style={{
          marginTop: 8,
          padding: '8px 10px',
          border: '1px solid #000',
          background: '#f8fafc',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px 16px',
          alignItems: 'center',
          fontSize: '8.8pt',
          ...printExact,
        }}
      >
        <span>
          <strong>기록 회기:</strong> {summary.sessions}일 ({summary.totalTrials}회 중 {summary.successes}회 성공)
        </span>
        <span>
          <strong>달성률:</strong> {summary.rate === null ? '-' : `${summary.rate}%`} (목표 준거 {criterionPct}%)
        </span>
        <span>
          <strong>독립(5단계) 비율:</strong> {summary.independentRate === null ? '-' : `${summary.independentRate}%`}
        </span>
        <span>
          <strong>평균 촉진:</strong> {summary.avgPrompt === null ? '-' : `${summary.avgPrompt} / 5`}
        </span>
        <span
          style={{
            padding: '2px 8px',
            borderRadius: 99,
            border: `1px solid ${badge.border}`,
            background: badge.bg,
            color: badge.fg,
            fontWeight: 700,
            ...printExact,
          }}
        >
          성취 상태: {summary.status}
        </span>
      </div>

      {/* CSS 막대 추이 그래프 (인쇄에도 그대로 출력) */}
      {chartSessions.length > 0 && (
        <div style={{ marginTop: 8, border: '1px solid #000', padding: '6px 10px' }}>
          <div style={{ fontSize: '8.5pt', fontWeight: 700, marginBottom: 6 }}>
            날짜별 달성률 추이 (파란 막대 = 달성률 %, 목표 준거 {criterionPct}%)
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 76, position: 'relative' }}>
            {chartSessions.map((item, idx) => (
              <div
                key={idx}
                style={{
                  flex: 1,
                  maxWidth: 64,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                }}
              >
                <div style={{ fontSize: '7.5pt', fontWeight: 700 }}>{item.pct}%</div>
                <div
                  style={{
                    width: '68%',
                    height: `${Math.max(4, ((item.pct || 0) / 100) * 46)}px`,
                    background: (item.pct || 0) >= criterionPct ? '#16a34a' : '#2563eb',
                    borderRadius: '2px 2px 0 0',
                    ...printExact,
                  }}
                />
                <div style={{ fontSize: '7pt', borderTop: '1px solid #000', width: '100%', textAlign: 'center', paddingTop: 2 }}>
                  {item.date ? item.date.slice(5) : `#${idx + 1}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
