'use client'

import React, { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { Eval2026Session } from './Eval2026Doc'
import {
  AIBox,
  type ApplyMode,
  type DocFieldDef,
  docTableStyle,
  docTitleStyle,
  FootNote,
  GuideBanner,
  HintArea,
  IEP_DOMAINS,
  IEP_PERIOD_FIELDS,
  IEP_PERIODS_BY_SEMESTER,
  IEP_SEMESTER_PLAN_FIELDS,
  IEP_SEMESTER_TAIL_FIELDS,
  IEP_STAGES,
  type IepDomain,
  type IepSemester,
  Inp,
  MethodPicker,
  NaRow,
  noSplit,
  PrintPreview,
  RoleLegend,
  roleOpacity,
  sheetBox,
  StageNotice,
  tdBase,
  tdEdit,
  thBase,
  writerMark,
  type WriterRole,
} from './doc'

export type IepPeriodData = {
  goal: string
  content: string
  method: string
  criteria: string
  evaluation: string
}

export type IepPlanRecord = {
  year: string
  semester: IepSemester
  classroom: string
  code: string
  domain: IepDomain
  current_level: string
  semester_goal: string
  semester_eval: string
  notes: string
  guardian_note: string
  periods: Record<string, IepPeriodData>
  saved_at?: string
}

type DraftResp = {
  mode: string
  choices: Record<string, string[]>
  messages: Record<string, string>
}

const DOC_ROLES: readonly WriterRole[] = ['homeroom', 'subject', 'auto']

const emptyPeriod = (): IepPeriodData => ({
  goal: '',
  content: '',
  method: '',
  criteria: '',
  evaluation: '',
})

export function blankIepPlan(
  classroom: string,
  year: string,
  semester: IepSemester,
  code: string,
  domain: IepDomain,
): IepPlanRecord {
  const [p1, p2] = IEP_PERIODS_BY_SEMESTER[semester]
  return {
    year,
    semester,
    classroom,
    code,
    domain,
    current_level: '',
    semester_goal: '',
    semester_eval: '',
    notes: '',
    guardian_note: '',
    periods: { [p1]: emptyPeriod(), [p2]: emptyPeriod() },
  }
}

function stageFilled(plan: IepPlanRecord | undefined, stageOrder: number): boolean {
  if (!plan) return false
  const [p1, p2] = IEP_PERIODS_BY_SEMESTER[plan.semester]
  switch (stageOrder) {
    case 1:
    case 7:
      return Boolean(plan.current_level.trim() && plan.semester_goal.trim())
    case 2:
    case 8:
      return Boolean(plan.periods[p1]?.goal.trim())
    case 3:
    case 9:
      return Boolean(plan.periods[p1]?.evaluation.trim())
    case 4:
    case 10:
      return Boolean(plan.periods[p2]?.goal.trim())
    case 5:
    case 11:
      return Boolean(plan.periods[p2]?.evaluation.trim())
    case 6:
    case 12:
      return Boolean(plan.semester_eval.trim())
    default:
      return false
  }
}

function countCompletedStages(plans: IepPlanRecord[], code: string, domain: IepDomain): number {
  const s1 = plans.find(p => p.code === code && p.domain === domain && p.semester === '1')
  const s2 = plans.find(p => p.code === code && p.domain === domain && p.semester === '2')
  return IEP_STAGES.filter(st => stageFilled(st.semester === '1' ? s1 : s2, st.order)).length
}

function IepDomainSheet({
  record,
  edit,
  canWrite,
  canExport,
  schoolRoster,
  students,
  loadedClass,
  focus,
  activeStage,
  onFocus,
  onSelectStudent,
  onChangeTop,
  onChangePeriod,
  onCopy,
  compactHeading = false,
}: {
  record: IepPlanRecord
  edit: boolean
  canWrite: boolean
  canExport: boolean
  schoolRoster: boolean
  students: string[]
  loadedClass: string
  focus: WriterRole | null
  activeStage?: number | null
  onFocus?: (r: WriterRole | null) => void
  onSelectStudent?: (code: string) => void
  onChangeTop?: (key: 'code' | 'current_level' | 'semester_goal' | 'semester_eval' | 'notes' | 'guardian_note', value: string) => void
  onChangePeriod?: (period: string, key: keyof IepPeriodData, value: string) => void
  onCopy?: (text: string, label: string) => void
  compactHeading?: boolean
}) {
  const td = edit ? tdEdit : tdBase
  const [p1, p2] = IEP_PERIODS_BY_SEMESTER[record.semester]
  const semNum = record.semester
  const canCopyField = canExport && /^[0-9]{4}$/.test(record.code)
  const stageHighlight = (orders: number[]): React.CSSProperties =>
    edit && activeStage && orders.includes(activeStage) ? { outline: '2px solid #2563eb', outlineOffset: -2 } : {}

  function renderTopField(def: DocFieldDef) {
    const key = def.key as 'current_level' | 'semester_goal' | 'semester_eval' | 'notes' | 'guardian_note'
    const val = record[key] || ''
    if (def.kind === 'na') {
      return (
        <NaRow
          value={val}
          onChange={v => onChangeTop?.(key, v)}
          hint={def.hint}
          bankKey={def.bankKey}
          edit={edit}
          readOnly={!canWrite}
          ariaLabel={def.label.replace(/\n/g, ' ')}
        />
      )
    }
    return (
      <HintArea
        value={val}
        onChange={v => onChangeTop?.(key, v)}
        hint={def.hint}
        bankKey={def.bankKey}
        edit={edit}
        readOnly={!canWrite}
        rows={def.rows || 2}
        neisLimit={def.neisLimit}
        showCopy={def.showCopy !== false}
        canCopy={canCopyField}
        onCopy={edit ? () => onCopy?.(val, `${record.domain} ${def.label.replace(/\n/g, ' ')}`) : undefined}
        ariaLabel={def.label.replace(/\n/g, ' ')}
      />
    )
  }

  function renderPeriodField(period: string, def: DocFieldDef) {
    const key = def.key as keyof IepPeriodData
    const val = record.periods[period]?.[key] || ''
    const aria = `${period} ${def.label.replace(/\n/g, ' ')}`
    if (def.kind === 'method') {
      return (
        <MethodPicker
          value={val}
          onChange={v => onChangePeriod?.(period, key, v)}
          hint={def.hint}
          edit={edit}
          readOnly={!canWrite}
          canCopy={canCopyField}
          onCopy={edit ? () => onCopy?.(val, `${record.domain} ${aria}`) : undefined}
        />
      )
    }
    return (
      <HintArea
        value={val}
        onChange={v => onChangePeriod?.(period, key, v)}
        hint={def.hint}
        bankKey={def.bankKey}
        edit={edit}
        readOnly={!canWrite}
        rows={def.rows || 2}
        neisLimit={def.neisLimit}
        showCopy={def.showCopy !== false}
        canCopy={canCopyField}
        onCopy={edit ? () => onCopy?.(val, `${record.domain} ${aria}`) : undefined}
        ariaLabel={aria}
      />
    )
  }

  const stageOrders =
    semNum === '1'
      ? { plan: [1], p1Plan: [2], p1Eval: [3], p2Plan: [4], p2Eval: [5], semEval: [6] }
      : { plan: [7], p1Plan: [8], p1Eval: [9], p2Plan: [10], p2Eval: [11], semEval: [12] }

  return (
    <div>
      {compactHeading ? (
        <h2 style={{ fontSize: '11.5pt', fontWeight: 700, margin: '10px 0 4px', borderLeft: '4px solid #000', paddingLeft: 6 }}>
          영역: {record.domain} ({record.year}학년도 {semNum}학기)
        </h2>
      ) : (
        <>
          <h1 style={docTitleStyle}>
            {record.year}학년도 {semNum}학기 개별화교육계획(IEP) — {record.domain}
          </h1>
          <RoleLegend roles={DOC_ROLES} edit={edit} focus={focus} onFocus={onFocus} />
        </>
      )}

      <table style={docTableStyle}>
        <colgroup>
          <col style={{ width: '10%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '26%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '32%' }} />
        </colgroup>
        <tbody>
          {!compactHeading && (
            <>
              <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'auto') }}>
                <th style={thBase} colSpan={2}>
                  {writerMark('auto')}학년도 / 학기
                </th>
                <td style={td}>
                  {record.year}학년도 {semNum}학기
                </td>
                <th style={thBase}>{writerMark('auto')}학급 / 영역</th>
                <td style={td}>
                  {record.classroom || '-'} · <strong>{record.domain}</strong>
                </td>
              </tr>
              <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'auto') }}>
                <th style={thBase} colSpan={2}>
                  {writerMark('auto')}학생코드 *
                </th>
                <td style={td} colSpan={3}>
                  {edit ? (
                    schoolRoster ? (
                      <select
                        aria-label="학생코드"
                        value={record.code}
                        disabled={!canWrite || loadedClass !== record.classroom}
                        onChange={e => onSelectStudent?.(e.target.value)}
                        style={{ width: 220, padding: '4px 6px', fontSize: '9.5pt', border: '1px dashed #93c5fd', background: '#f8fbff', borderRadius: 4 }}
                      >
                        <option value="">학생 선택</option>
                        {record.code && !students.includes(record.code) && <option value={record.code}>{record.code}</option>}
                        {(loadedClass === record.classroom ? students : []).map(code => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Inp
                        value={record.code}
                        onChange={v => onChangeTop?.('code', v)}
                        readOnly={!canWrite}
                        maxLength={4}
                        inputMode="numeric"
                        width={180}
                        placeholder="4자리 숫자 (예: 9001)"
                        ariaLabel="학생코드"
                      />
                    )
                  ) : (
                    record.code || '-'
                  )}
                </td>
              </tr>
            </>
          )}

          {/* 학기 계획: 현행수준 · 학기 목표 */}
          {IEP_SEMESTER_PLAN_FIELDS.map(def => (
            <tr key={def.key} style={{ ...noSplit, ...roleOpacity(edit, focus, def.writer), ...stageHighlight(stageOrders.plan) }}>
              <th style={thBase} colSpan={2}>
                {writerMark(def.writer)}
                {semNum}학기 {def.label}
                {def.required ? ' *' : ''}
              </th>
              <td style={td} colSpan={3}>
                {renderTopField(def)}
              </td>
            </tr>
          ))}

          {/* 기간 1 (3-4월 또는 8-10월) + 기간 2 (5-7월 또는 11-2월) */}
          {[
            { period: p1, planOrd: stageOrders.p1Plan, evalOrd: stageOrders.p1Eval },
            { period: p2, planOrd: stageOrders.p2Plan, evalOrd: stageOrders.p2Eval },
          ].map(({ period, planOrd, evalOrd }) =>
            IEP_PERIOD_FIELDS.map((def, idx) => (
              <tr
                key={`${period}-${def.key}`}
                style={{
                  ...noSplit,
                  ...roleOpacity(edit, focus, def.writer),
                  ...stageHighlight(def.key === 'evaluation' ? evalOrd : planOrd),
                }}
              >
                {idx === 0 && (
                  <th style={thBase} rowSpan={IEP_PERIOD_FIELDS.length}>
                    {period}
                  </th>
                )}
                <th style={thBase}>
                  {writerMark(def.writer)}
                  {def.label}
                  {def.required ? ' *' : ''}
                </th>
                <td style={td} colSpan={3}>
                  {renderPeriodField(period, def)}
                </td>
              </tr>
            )),
          )}

          {/* 학기 평가 · 특이사항 · 보호자 의견 */}
          {IEP_SEMESTER_TAIL_FIELDS.map(def => (
            <tr
              key={def.key}
              style={{
                ...noSplit,
                ...roleOpacity(edit, focus, def.writer),
                ...(def.key === 'semester_eval' ? stageHighlight(stageOrders.semEval) : {}),
              }}
            >
              <th style={thBase} colSpan={2}>
                {writerMark(def.writer)}
                {def.key === 'semester_eval' ? `${semNum}학기 평가` : def.label}
              </th>
              <td style={td} colSpan={3}>
                {renderTopField(def)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!compactHeading && (
        <FootNote text="학기 평가는 해당 학기 기간 평가와 시행기록만 근거로 씁니다. 나이스 글자 수 제한은 학교 안내를 확인하세요." />
      )}
    </div>
  )
}

export default function IepDoc({
  session,
  classroom,
  onClassroomChange,
}: {
  session: Eval2026Session
  classroom: string
  onClassroomChange: (cls: string) => void
}) {
  const [year, setYear] = useState('2027')
  const [semester, setSemester] = useState<IepSemester>('1')
  const [domain, setDomain] = useState<IepDomain>('의사소통')
  const [code, setCode] = useState('')
  const [activeStage, setActiveStage] = useState<number | null>(1)
  const [record, setRecord] = useState<IepPlanRecord>(() => blankIepPlan(classroom, '2027', '1', '', '의사소통'))
  const [plans, setPlans] = useState<IepPlanRecord[]>([])
  const [students, setStudents] = useState<string[]>([])
  const [loadedClass, setLoadedClass] = useState('')
  const [focus, setFocus] = useState<WriterRole | null>(null)
  const [draft, setDraft] = useState<DraftResp | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [previewMode, setPreviewMode] = useState<'none' | 'single' | 'bundle'>('none')
  const [reload, setReload] = useState(0)

  const canWrite = session.access.write.includes(classroom)
  const canExport = session.access.export.includes(classroom)

  useEffect(() => {
    setCode('')
    setRecord(blankIepPlan(classroom, year, semester, '', domain))
    setDirty(false)
    setDraft(null)
    setPreviewMode('none')
  }, [classroom, year]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true
    setLoadedClass('')
    if (classroom) {
      Promise.all([
        apiRequest<IepPlanRecord[]>(`iep/plans?classroom=${encodeURIComponent(classroom)}&year=${year}`),
        apiRequest<{ students: string[] }>(`class-workspace?classroom=${encodeURIComponent(classroom)}`),
      ])
        .then(([list, ws]) => {
          if (!active) return
          setPlans(list)
          setStudents(ws.students)
          setLoadedClass(classroom)
        })
        .catch(err => {
          if (active) setError(err instanceof Error ? err.message : 'IEP 목록을 불러오지 못했습니다.')
        })
    }
    return () => {
      active = false
    }
  }, [classroom, year, reload])

  function loadSelection(nextCode: string, nextSem: IepSemester, nextDomain: IepDomain, nextStage?: number) {
    if (dirty && !window.confirm('저장하지 않은 입력이 있습니다. 다른 영역·단계로 이동할까요?')) return
    setCode(nextCode)
    setSemester(nextSem)
    setDomain(nextDomain)
    if (nextStage) setActiveStage(nextStage)
    const found = plans.find(p => p.code === nextCode && p.semester === nextSem && p.domain === nextDomain)
    setRecord(found ? structuredClone(found) : blankIepPlan(classroom, year, nextSem, nextCode, nextDomain))
    setDirty(false)
    setDraft(null)
    setPreviewMode('none')
  }

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await work()
    } catch (err) {
      setError(err instanceof Error ? err.message : '작업을 완료하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  function updateTop(key: 'code' | 'current_level' | 'semester_goal' | 'semester_eval' | 'notes' | 'guardian_note', value: string) {
    if (key === 'code') setCode(value)
    setDirty(true)
    setRecord(old => ({ ...old, [key]: value }))
  }

  function updatePeriod(period: string, key: keyof IepPeriodData, value: string) {
    setDirty(true)
    setRecord(old => ({
      ...old,
      periods: {
        ...old.periods,
        [period]: { ...(old.periods[period] || emptyPeriod()), [key]: value },
      },
    }))
  }

  async function savePlan() {
    if (!/^[0-9]{4}$/.test(record.code)) {
      setError('4자리 학생코드를 선택하거나 입력하세요.')
      return
    }
    await run(async () => {
      const saved = await apiRequest<IepPlanRecord>('iep/plans', record)
      setRecord(saved)
      setPlans(prev => [
        ...prev.filter(p => !(p.code === saved.code && p.semester === saved.semester && p.domain === saved.domain)),
        saved,
      ])
      setDirty(false)
      setNotice(`학생코드 ${saved.code} · ${saved.semester}학기 ${saved.domain} IEP를 저장했습니다.`)
    })
  }

  async function fetchDraft() {
    if (!/^[0-9]{4}$/.test(record.code)) {
      setError('4자리 학생코드를 먼저 선택하세요.')
      return
    }
    await run(async () => {
      const resp = await apiRequest<DraftResp>('iep/draft', record)
      setDraft(resp)
    })
  }

  function applyDraft(mode: ApplyMode) {
    if (!draft) return
    const [p1, p2] = IEP_PERIODS_BY_SEMESTER[record.semester]
    setDirty(true)
    setRecord(old => {
      const mergeStr = (cur: string, add: string) => {
        if (!add.trim()) return cur
        if (!cur.trim()) return add.trim()
        return mode === 'append' ? `${cur.trim()}\n${add.trim()}` : cur
      }
      const nextPeriods = { ...old.periods }
      for (const p of [p1, p2]) {
        const text = (draft.choices[p] || []).join('\n')
        nextPeriods[p] = {
          ...(nextPeriods[p] || emptyPeriod()),
          evaluation: mergeStr(nextPeriods[p]?.evaluation || '', text),
        }
      }
      const semText = (draft.choices.semester_eval || []).join('\n')
      return {
        ...old,
        periods: nextPeriods,
        semester_eval: mergeStr(old.semester_eval, semText),
      }
    })
    setNotice(mode === 'empty' ? 'AI 초안을 빈 평가 칸에만 반영했습니다.' : 'AI 초안을 평가 칸 뒤에 덧붙였습니다.')
  }

  async function copyNeis(text: string, label: string) {
    await run(async () => {
      await apiRequest('documents/print-audit', { doc: 'iep', classroom, code: record.code, format: 'copy' })
      await navigator.clipboard.writeText(text)
      setNotice(`${label} 내용을 클립보드에 복사했습니다.`)
    })
  }

  // 2학기 계획(7단계)에서 1학기 평가(6단계) 참조
  const s1Match = plans.find(p => p.code === record.code && p.semester === '1' && p.domain === record.domain)
  const s1EvalText = s1Match?.semester_eval?.trim() || ''

  // 규칙 9: 앞 단계가 비어 있으면 표 위에 노란 안내 1줄만 띄우고 막지 않음
  const [p1, p2] = IEP_PERIODS_BY_SEMESTER[record.semester]
  let stageNoticeMsg = ''
  if (record.semester === '2' && !s1EvalText) {
    stageNoticeMsg = '앞 단계(1학기 평가)가 비어 있습니다. 2학기 계획을 먼저 작성할 수 있습니다.'
  } else if (!record.current_level.trim() || !record.semester_goal.trim()) {
    stageNoticeMsg = `앞 단계(${record.semester}학기 현행수준·학기 목표)가 비어 있습니다. 기간 목표를 먼저 작성할 수 있습니다.`
  } else if (!record.periods[p1]?.evaluation?.trim() || !record.periods[p2]?.evaluation?.trim()) {
    stageNoticeMsg = `앞 단계(${p1} 또는 ${p2} 기간 평가)가 비어 있습니다. 학기 평가는 두 기간 평가와 시행기록을 근거로 작성합니다.`
  }

  const allCodes = [...new Set([...students, ...plans.map(p => p.code)])].sort()

  // 학생 1명 × 5영역 × 학기 전체 묶음(인쇄 미리보기용)
  const bundleRecords: IepPlanRecord[] = IEP_DOMAINS.map(d => {
    if (d === record.domain) return record
    return plans.find(p => p.code === record.code && p.semester === record.semester && p.domain === d) || blankIepPlan(classroom, year, record.semester, record.code, d)
  })

  return (
    <div>
      <div className="no-print">
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}

        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          {/* 상단 선택 + 학급×학생×5영역 현황표 */}
          <section>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontWeight: 700 }}>
                학년도
                <select value={year} onChange={e => setYear(e.target.value)} style={{ width: 'auto' }}>
                  <option value="2027">2027학년도</option>
                  <option value="2026">2026학년도</option>
                </select>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontWeight: 700 }}>
                학급
                <select value={classroom} onChange={e => onClassroomChange(e.target.value)} style={{ width: 'auto', minWidth: 110 }}>
                  {session.classes.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => setReload(v => v + 1)}>
                목록 새로고침
              </button>
            </div>

            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 700, marginBottom: 6 }}>
                학급 × 학생 × 5영역 진행 현황표 (12단계 기준)
              </summary>
              <table style={{ marginTop: 6 }}>
                <thead>
                  <tr>
                    <th>학생코드</th>
                    {IEP_DOMAINS.map(d => (
                      <th key={d}>{d}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {allCodes.map(c => (
                    <tr key={c}>
                      <td>
                        <button type="button" onClick={() => loadSelection(c, semester, domain)}>
                          {c}
                        </button>
                      </td>
                      {IEP_DOMAINS.map(d => {
                        const done = countCompletedStages(plans, c, d)
                        return (
                          <td key={d}>
                            <button type="button" onClick={() => loadSelection(c, semester, d)} style={{ padding: '2px 7px', fontSize: '0.82rem' }}>
                              {done}/12단계
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                  {allCodes.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ color: '#64748b' }}>
                        등록된 학생이 없습니다. 아래 표에 4자리 학생코드를 입력하세요.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </details>

            {/* 5영역 탭 */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              {IEP_DOMAINS.map(d => {
                const active = d === domain
                const done = code ? countCompletedStages(plans, code, d) : 0
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => loadSelection(code, semester, d)}
                    style={{
                      margin: 0,
                      background: active ? '#173855' : '#fff',
                      color: active ? '#fff' : '#173855',
                      borderColor: '#173855',
                    }}
                  >
                    {d}
                    {code ? ` (${done}/12)` : ''}
                  </button>
                )
              })}
            </div>

            {/* 한 해 순환 12단계 띠 (순서 그대로) */}
            <div style={{ marginTop: 10, padding: '8px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                한 해 순환 12단계 ({domain}) — 단계를 누르면 해당 학기·칸으로 이동합니다
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {IEP_STAGES.map(st => {
                  const planForStage =
                    st.semester === record.semester
                      ? record
                      : plans.find(p => p.code === record.code && p.semester === st.semester && p.domain === record.domain)
                  const filled = stageFilled(planForStage, st.order)
                  const selected = st.order === activeStage && st.semester === semester
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        if (st.semester !== semester) {
                          loadSelection(code, st.semester, domain, st.order)
                        } else {
                          setActiveStage(st.order)
                        }
                      }}
                      style={{
                        margin: 0,
                        padding: '4px 8px',
                        fontSize: '0.78rem',
                        borderRadius: 6,
                        borderColor: selected ? '#2563eb' : filled ? '#16a34a' : '#cbd5e1',
                        background: selected ? '#dbeafe' : filled ? '#f0fdf4' : '#fff',
                        color: selected ? '#1e3a8a' : filled ? '#166534' : '#475569',
                      }}
                    >
                      {st.order}. {st.label} ({st.timing}){filled ? ' ✓' : ''}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* 2학기 계획(7단계)일 때 1학기 평가(6단계) 근거 연계 상자 */}
          {semester === '2' && s1EvalText && (
            <section style={{ padding: '10px 14px', background: '#f0f9ff', borderColor: '#bae6fd' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.88rem', color: '#0c4a6e' }}>1학기 평가(6단계) 근거 — 2학기 현행수준 연계</strong>
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => {
                    updateTop(
                      'current_level',
                      record.current_level.trim() ? `${record.current_level.trim()}\n[1학기 평가 연계] ${s1EvalText}` : s1EvalText,
                    )
                    setNotice('1학기 평가를 2학기 현행수준에 이어 썼습니다.')
                  }}
                >
                  2학기 현행수준에 이어쓰기
                </button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{s1EvalText}</p>
            </section>
          )}

          {/* AI 평가 초안 도구 막대 */}
          <section style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="primary"
                disabled={!canWrite || session.ai_mode === 'off'}
                onClick={() => void fetchDraft()}
              >
                AI로 기간·학기 평가 초안 받기
              </button>
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                시행기록과 기간 평가 근거만으로 초안을 만듭니다. 근거가 없으면 칸을 비우고 안내합니다.
              </span>
            </div>
            {draft && (
              <AIBox
                title={`${semester}학기 ${domain} 평가 초안 (모니터링·기간 평가 근거)`}
                sections={[
                  { key: p1, label: `${p1} 기간 평가 후보`, items: draft.choices[p1] || [] },
                  { key: p2, label: `${p2} 기간 평가 후보`, items: draft.choices[p2] || [] },
                  { key: 'semester_eval', label: `${semester}학기 평가 후보`, items: draft.choices.semester_eval || [] },
                ]}
                messages={draft.messages}
                disabled={!canWrite}
                onApply={applyDraft}
                onClose={() => setDraft(null)}
              />
            )}
          </section>

          {/* 작성 화면 = 인쇄 양식 표 */}
          <div style={sheetBox} data-doc-sheet="iep">
            <GuideBanner
              tip={
                <>
                  목표는 조건·행동·<strong>기준(5회 중 4회)</strong>으로 &lsquo;~한다&rsquo;, 평가 계획은{' '}
                  <strong>&lsquo;~하는가?&rsquo;</strong> 질문형, 평가는 <strong>관찰한 사실</strong>만 &lsquo;~함&rsquo;으로 씁니다.
                </>
              }
            />
            <StageNotice message={stageNoticeMsg} />
            <IepDomainSheet
              record={record}
              edit={true}
              canWrite={canWrite}
              canExport={canExport}
              schoolRoster={session.school_roster}
              students={students}
              loadedClass={loadedClass}
              focus={focus}
              activeStage={activeStage}
              onFocus={setFocus}
              onSelectStudent={c => loadSelection(c, semester, domain)}
              onChangeTop={updateTop}
              onChangePeriod={updatePeriod}
              onCopy={(text, lbl) => void copyNeis(text, lbl)}
            />
          </div>

          {/* 하단 저장 및 미리보기 버튼 */}
          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="primary" disabled={!canWrite} onClick={() => void savePlan()}>
              현재 영역({domain} · {semester}학기) 저장
            </button>
            <button
              type="button"
              disabled={!canExport || !/^[0-9]{4}$/.test(record.code)}
              onClick={() => setPreviewMode(m => (m === 'single' ? 'none' : 'single'))}
            >
              {previewMode === 'single' ? '미리보기 닫기' : '현재 영역 A4 미리보기'}
            </button>
            <button
              type="button"
              disabled={!canExport || !/^[0-9]{4}$/.test(record.code)}
              onClick={() => setPreviewMode(m => (m === 'bundle' ? 'none' : 'bundle'))}
            >
              {previewMode === 'bundle' ? '5영역 미리보기 닫기' : `학생 1명 · 5영역 ${semester}학기 전체 A4 미리보기`}
            </button>
          </div>
        </fieldset>
      </div>

      {/* 단일 영역 미리보기 */}
      <PrintPreview
        open={previewMode === 'single'}
        title={`${record.year}학년도 ${record.semester}학기 IEP — ${record.domain}`}
        filename={`${record.year}_${record.semester}학기_IEP_${record.code}_${record.domain}`}
        onClose={() => setPreviewMode('none')}
        onAuditPrint={() => apiRequest('documents/print-audit', { doc: 'iep', classroom, code: record.code, format: 'print' }).then(() => undefined)}
        onAuditHwpx={() => apiRequest('documents/print-audit', { doc: 'iep', classroom, code: record.code, format: 'hwpx' }).then(() => undefined)}
        onDone={setNotice}
      >
        <IepDomainSheet
          record={record}
          edit={false}
          canWrite={false}
          canExport={canExport}
          schoolRoster={session.school_roster}
          students={students}
          loadedClass={loadedClass}
          focus={null}
        />
      </PrintPreview>

      {/* 학생 1명 × 5영역 × 학기 전체 미리보기 (규칙 11) */}
      <PrintPreview
        open={previewMode === 'bundle'}
        title={`${record.year}학년도 ${record.semester}학기 개별화교육계획(IEP) 5영역`}
        filename={`${record.year}_${record.semester}학기_IEP_5영역_${record.code}`}
        onClose={() => setPreviewMode('none')}
        onAuditPrint={() => apiRequest('documents/print-audit', { doc: 'iep', classroom, code: record.code, format: 'print' }).then(() => undefined)}
        onAuditHwpx={() => apiRequest('documents/print-audit', { doc: 'iep', classroom, code: record.code, format: 'hwpx' }).then(() => undefined)}
        onDone={setNotice}
      >
        <div>
          <h1 style={docTitleStyle}>
            {record.year}학년도 {record.semester}학기 개별화교육계획(IEP) — 5영역 전체
          </h1>
          <RoleLegend roles={DOC_ROLES} edit={false} />
          <table style={{ ...docTableStyle, marginBottom: 8 }}>
            <colgroup>
              <col style={{ width: '18%' }} />
              <col style={{ width: '32%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '32%' }} />
            </colgroup>
            <tbody>
              <tr>
                <th style={thBase}>학년도 / 학기</th>
                <td style={tdBase}>
                  {record.year}학년도 {record.semester}학기
                </td>
                <th style={thBase}>학급 / 학생코드</th>
                <td style={tdBase}>
                  {record.classroom} · {record.code}
                </td>
              </tr>
            </tbody>
          </table>
          {bundleRecords.map((item, idx) => (
            <div key={item.domain} data-page-break={idx > 0 ? 'true' : undefined}>
              <IepDomainSheet
                record={item}
                edit={false}
                canWrite={false}
                canExport={canExport}
                schoolRoster={session.school_roster}
                students={students}
                loadedClass={loadedClass}
                focus={null}
                compactHeading={true}
              />
            </div>
          ))}
          <FootNote text="학기 평가는 해당 학기 기간 평가와 시행기록만 근거로 씁니다. 나이스 글자 수 제한은 학교 안내를 확인하세요." />
        </div>
      </PrintPreview>
    </div>
  )
}
