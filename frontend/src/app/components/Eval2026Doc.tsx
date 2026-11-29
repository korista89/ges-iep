'use client'

import React, { useEffect, useRef, useState } from 'react'
import ObservationGuide from '../ObservationGuide'
import Eval2026AiWorkflow from './Eval2026AiWorkflow'
import { ApiError, apiRequest } from '../lib/api'
import { reviewPastedPlans } from '../lib/tsv'
import {
  AIBox,
  type ApplyMode,
  type DocFieldDef,
  EVAL2026_COMPETENCIES,
  EVAL2026_OBSERVATION_FIELD,
  EVAL2026_PLAN_FIELDS,
  EVAL2026_RESULT_FIELDS,
  EVAL2026_SUBJECTS,
  FootNote,
  formatTimelineText,
  GuideBanner,
  HintArea,
  Inp,
  mergeInto,
  MethodPicker,
  NaRow,
  noSplit,
  parseTimelineText,
  PrintPreview,
  RoleLegend,
  roleOpacity,
  SentencePicker,
  sheetBox,
  StageNotice,
  tdBase,
  tdEdit,
  thBase,
  TimelineRows,
  type TimelineItem,
  docTableStyle,
  docTitleStyle,
  writerMark,
  type WriterRole,
} from './doc'

export type Access = Record<'read' | 'write' | 'export', string[]>
export type AiMode = 'off' | 'mock' | 'gemini'

export type Eval2026Session = {
  classes: string[]
  ai_mode: AiMode
  access: Access
  school_roster: boolean
  can_sync_roster: boolean
}

type ResultKey = 'period_eval' | 'semester_eval'
type Row = Record<string, string> & { classroom: string; code: string; subject: string; revision: string }
type PendingRow = Pick<Row, 'code' | 'subject'> & { values: Record<string, string> }
type Choices = { choices: Record<ResultKey, string[]>; messages: Record<ResultKey, string> }

const ALL_PLAN_KEYS = EVAL2026_PLAN_FIELDS.map(f => f.key)
const ALL_RESULT_KEYS: ResultKey[] = ['period_eval', 'semester_eval']
const PASTE_LABELS = [
  '학생코드',
  '과목 또는 영역',
  '학기 핵심 지도 역량',
  '학기 현행수준',
  '2학기 목표',
  '11-2월 목표',
  '내용',
  '방법',
  '평가 계획',
  '8-10월 평가',
]
const PASTE_KEYS = ['code', 'subject', ...ALL_PLAN_KEYS]
const MODE_LABELS: Record<AiMode, string> = {
  off: 'AI 꺼짐 · 직접 작성 가능',
  mock: 'Mock AI · 로컬 테스트',
  gemini: 'Gemini API · 외부 전송',
}
const DOC_ROLES: readonly WriterRole[] = ['homeroom', 'subject', 'auto']

const blankRow = (classroom: string): Row => ({
  classroom,
  code: '',
  subject: '',
  observation: '',
  revision: '',
  ...Object.fromEntries([...ALL_PLAN_KEYS, ...ALL_RESULT_KEYS].map(k => [k, ''])),
})

function Eval2026Sheet({
  row,
  obsRows,
  edit,
  canWrite,
  canExport,
  schoolRoster,
  students,
  loadedClass,
  focus,
  onFocus,
  onUpdate,
  onSelectStudent,
  onObsRowsChange,
  onCopy,
  choices,
  checked,
  onToggleChoice,
}: {
  row: Row
  obsRows: TimelineItem[]
  edit: boolean
  canWrite: boolean
  canExport: boolean
  schoolRoster: boolean
  students: string[]
  loadedClass: string
  focus: WriterRole | null
  onFocus?: (r: WriterRole | null) => void
  onUpdate?: (key: string, value: string) => void
  onSelectStudent?: (code: string) => void
  onObsRowsChange?: (rows: TimelineItem[]) => void
  onCopy?: (key: string, label: string) => void
  choices?: Choices
  checked?: Record<string, string[]>
  onToggleChoice?: (key: ResultKey, sentence: string, selected: boolean) => void
}) {
  const td = edit ? tdEdit : tdBase
  const lockedIdentity = !canWrite || !!row.revision
  const canCopyField = canExport && !!row.code && !!row.subject

  function renderFieldCell(def: DocFieldDef) {
    const val = row[def.key] || ''
    if (def.kind === 'method') {
      return (
        <MethodPicker
          value={val}
          onChange={v => onUpdate?.(def.key, v)}
          hint={def.hint}
          edit={edit}
          readOnly={!canWrite}
          canCopy={canCopyField}
          onCopy={edit ? () => onCopy?.(def.key, def.label.replace(/\n/g, ' ')) : undefined}
        />
      )
    }
    if (def.kind === 'na') {
      return (
        <NaRow
          value={val}
          onChange={v => onUpdate?.(def.key, v)}
          hint={def.hint}
          bankKey={def.bankKey}
          edit={edit}
          readOnly={!canWrite}
          ariaLabel={def.label.replace(/\n/g, ' ')}
        />
      )
    }
    if (def.key === 'competency' && edit) {
      const selected = val
        .split(/[,·/\n]/)
        .map(s => s.trim())
        .filter(Boolean)
      return (
        <div>
          <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {EVAL2026_COMPETENCIES.map(comp => {
              const on = selected.includes(comp)
              return (
                <button
                  key={comp}
                  type="button"
                  disabled={!canWrite}
                  onClick={() => {
                    const next = on ? selected.filter(x => x !== comp) : [...selected, comp]
                    onUpdate?.('competency', next.join(', '))
                  }}
                  style={{
                    padding: '3px 9px',
                    fontSize: '0.8rem',
                    borderRadius: 999,
                    border: on ? '1px solid #2563eb' : '1px solid #cbd5e1',
                    background: on ? '#dbeafe' : '#fff',
                    color: on ? '#1d4ed8' : '#334155',
                    fontWeight: on ? 700 : 500,
                    cursor: canWrite ? 'pointer' : 'default',
                  }}
                >
                  {on ? '✓ ' : '+ '}
                  {comp}
                </button>
              )
            })}
          </div>
          <HintArea
            value={val}
            onChange={v => onUpdate?.(def.key, v)}
            hint={def.hint}
            bankKey={def.bankKey}
            edit={edit}
            readOnly={!canWrite}
            rows={1}
            showCopy={false}
            ariaLabel={def.label.replace(/\n/g, ' ')}
          />
        </div>
      )
    }
    const isResult = def.key === 'period_eval' || def.key === 'semester_eval'
    const resultKey = def.key as ResultKey
    const extraPicker =
      edit && isResult && choices ? (
        <div className="no-print" style={{ marginTop: 4 }}>
          {choices.messages[resultKey] && (
            <div style={{ fontSize: '0.78rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 4, padding: '4px 8px', marginBottom: 4 }}>
              {choices.messages[resultKey]}
            </div>
          )}
          {choices.choices[resultKey]?.length > 0 && (
            <SentencePicker
              value={val}
              onChange={() => {}}
              groups={[{ group: '관찰 근거로 고른 AI 초안 후보', items: choices.choices[resultKey] }]}
              disabled={!canWrite}
              summaryLabel="＋ 관찰 근거 AI 초안 후보에서 고르기"
              isOn={sentence => (checked?.[resultKey] || []).includes(sentence) || val.includes(sentence)}
              onToggle={sentence => {
                const currentlyOn = (checked?.[resultKey] || []).includes(sentence) || val.includes(sentence)
                onToggleChoice?.(resultKey, sentence, !currentlyOn)
              }}
            />
          )}
        </div>
      ) : null

    return (
      <HintArea
        value={val}
        onChange={v => onUpdate?.(def.key, v)}
        hint={def.hint}
        bankKey={def.bankKey}
        edit={edit}
        readOnly={!canWrite}
        rows={def.rows || 2}
        neisLimit={def.neisLimit}
        showCopy={def.showCopy !== false}
        canCopy={canCopyField}
        onCopy={edit ? () => onCopy?.(def.key, def.label.replace(/\n/g, ' ')) : undefined}
        ariaLabel={def.label.replace(/\n/g, ' ')}
        extraPicker={extraPicker}
      />
    )
  }

  return (
    <>
      <h1 style={docTitleStyle}>2026학년도 2학기 개별화교육계획(IEP) 평가서</h1>
      <RoleLegend roles={DOC_ROLES} edit={edit} focus={focus} onFocus={onFocus} />
      <table style={docTableStyle}>
        <colgroup>
          <col style={{ width: '18%' }} />
          <col style={{ width: '32%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '32%' }} />
        </colgroup>
        <tbody>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'auto') }}>
            <th style={thBase}>{writerMark('auto')}학년도 / 학기</th>
            <td style={td}>2026학년도 2학기</td>
            <th style={thBase}>{writerMark('auto')}학급</th>
            <td style={td}>{row.classroom || '-'}</td>
          </tr>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'auto') }}>
            <th style={thBase}>
              {writerMark('auto')}학생코드 *
            </th>
            <td style={td}>
              {edit ? (
                schoolRoster ? (
                  <select
                    aria-label="학생코드"
                    value={row.code}
                    disabled={lockedIdentity || loadedClass !== row.classroom}
                    onChange={e => onSelectStudent?.(e.target.value)}
                    style={{ width: '100%', padding: '4px 6px', fontSize: '9.5pt', border: '1px dashed #93c5fd', background: '#f8fbff', borderRadius: 4 }}
                  >
                    <option value="">학생 선택</option>
                    {row.code && !students.includes(row.code) && <option value={row.code}>{row.code}</option>}
                    {(loadedClass === row.classroom ? students : []).map(code => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Inp
                    value={row.code}
                    onChange={v => onUpdate?.('code', v)}
                    readOnly={lockedIdentity}
                    maxLength={4}
                    inputMode="numeric"
                    placeholder="4자리 숫자 (예: 9001)"
                    ariaLabel="학생코드"
                  />
                )
              ) : (
                row.code || '-'
              )}
            </td>
            <th style={thBase}>
              {writerMark('homeroom')}과목 선택 *
            </th>
            <td style={td}>
              {edit ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <select
                    aria-label="과목 빠른 선택"
                    value={EVAL2026_SUBJECTS.includes(row.subject) ? row.subject : ''}
                    disabled={lockedIdentity}
                    onChange={e => {
                      if (e.target.value) onUpdate?.('subject', e.target.value)
                    }}
                    style={{ width: '100%', padding: '4px 6px', fontSize: '9.5pt', border: '1px dashed #93c5fd', background: '#f8fbff', borderRadius: 4 }}
                  >
                    <option value="">과목 선택 (또는 아래 직접 입력)</option>
                    {EVAL2026_SUBJECTS.map(subj => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                  <Inp
                    value={row.subject}
                    onChange={v => onUpdate?.('subject', v)}
                    readOnly={lockedIdentity}
                    maxLength={60}
                    placeholder="직접 입력 (예: 국어, 수학, 일상생활(의사소통))"
                    ariaLabel="과목 또는 영역"
                  />
                </div>
              ) : (
                row.subject || '-'
              )}
            </td>
          </tr>

          {EVAL2026_PLAN_FIELDS.map(def => (
            <tr key={def.key} style={{ ...noSplit, ...roleOpacity(edit, focus, def.writer) }}>
              <th style={thBase}>
                {writerMark(def.writer)}
                {def.label}
                {def.required ? ' *' : ''}
              </th>
              <td style={td} colSpan={3}>
                {renderFieldCell(def)}
              </td>
            </tr>
          ))}

          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, EVAL2026_OBSERVATION_FIELD.writer) }}>
            <th style={thBase}>
              {writerMark(EVAL2026_OBSERVATION_FIELD.writer)}
              {EVAL2026_OBSERVATION_FIELD.label}
            </th>
            <td style={td} colSpan={3}>
              <TimelineRows
                rows={obsRows}
                onChange={next => onObsRowsChange?.(next)}
                hint={EVAL2026_OBSERVATION_FIELD.hint}
                bankKey={EVAL2026_OBSERVATION_FIELD.bankKey}
                edit={edit}
                readOnly={!canWrite}
                maxRows={12}
                placeholder="활동 상황, 학생 반응, 의사소통 방식, 촉구 수준과 기록한 횟수"
                extraGuide={edit ? <ObservationGuide /> : undefined}
              />
            </td>
          </tr>

          {EVAL2026_RESULT_FIELDS.map(def => (
            <tr key={def.key} style={{ ...noSplit, ...roleOpacity(edit, focus, def.writer) }}>
              <th style={thBase}>
                {writerMark(def.writer)}
                {def.label}
                {def.required ? ' *' : ''}
              </th>
              <td style={td} colSpan={3}>
                {renderFieldCell(def)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <FootNote text="학기 평가는 기간 평가(8-10월·11-2월)와 관찰 근거만 바탕으로 씁니다. 나이스 글자 수 제한은 학교 안내를 확인하세요." />
    </>
  )
}

export default function Eval2026Doc({
  session,
  classroom,
  onClassroomChange,
}: {
  session: Eval2026Session
  classroom: string
  onClassroomChange: (cls: string) => void
}) {
  const [row, setRow] = useState<Row>(() => blankRow(classroom))
  const [obsRows, setObsRows] = useState<TimelineItem[]>([{ date: '', content: '' }])
  const [students, setStudents] = useState<string[]>([])
  const [saved, setSaved] = useState<Row[]>([])
  const [loadedClass, setLoadedClass] = useState('')
  const [reload, setReload] = useState(0)
  const [conflict, setConflict] = useState<Row>()
  const [choices, setChoices] = useState<Choices>()
  const [checked, setChecked] = useState<Record<string, string[]>>({})
  const [reviewed, setReviewed] = useState(false)
  const [paste, setPaste] = useState('')
  const [pending, setPending] = useState<PendingRow[]>([])
  const [dirty, setDirty] = useState(false)
  const [focus, setFocus] = useState<WriterRole | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const retry = useRef<{ payload: string; id: string }>()

  const classWritable = session.access.write.includes(classroom)
  const historical = session.school_roster && !!row.revision && loadedClass === classroom && !students.includes(row.code)
  const canWrite = classWritable && !historical
  const canExport = session.access.export.includes(classroom) && !historical
  const documentAccess = { classroom: row.classroom, code: row.code, subject: row.subject }

  // 학급 전환 시 작업 행 초기화
  useEffect(() => {
    setRow(blankRow(classroom))
    setObsRows([{ date: '', content: '' }])
    setDirty(false)
    setChoices(undefined)
    setChecked({})
    setConflict(undefined)
    setPending([])
    setPaste('')
    setPreview(false)
  }, [classroom])

  // 학급 워크스페이스 조회
  useEffect(() => {
    let active = true
    setLoadedClass('')
    if (classroom) {
      apiRequest<{ students: string[]; evaluations: Row[] }>('class-workspace?classroom=' + encodeURIComponent(classroom))
        .then(data => {
          if (active) {
            setSaved(data.evaluations)
            setStudents(data.students)
            setLoadedClass(classroom)
          }
        })
        .catch(err => {
          if (active) setError(err instanceof Error ? err.message : '학급 자료를 불러오지 못했습니다.')
        })
    }
    return () => {
      active = false
    }
  }, [classroom, reload])

  useEffect(() => {
    if (!dirty && !paste) return
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty, paste])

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

  function canLeave() {
    return (!dirty && !paste) || window.confirm('저장하지 않은 입력이 있습니다. 현재 입력을 닫을까요?')
  }

  function openRow(next: Row) {
    setDirty(false)
    setReviewed(false)
    setPaste('')
    setRow(next)
    setObsRows(parseTimelineText(next.observation))
    setConflict(undefined)
    setChoices(undefined)
    setChecked({})
    setPending([])
    setPreview(false)
  }

  function editRow(next: Row) {
    if (!canLeave()) return
    openRow(next)
  }

  function updateField(key: string, value: string) {
    setDirty(true)
    setRow(old => ({ ...old, [key]: value }))
    if (!ALL_RESULT_KEYS.includes(key as ResultKey)) {
      setChoices(undefined)
      setReviewed(false)
      setChecked({})
    }
  }

  function updateObsRows(nextRows: TimelineItem[]) {
    setObsRows(nextRows)
    updateField('observation', formatTimelineText(nextRows))
  }

  function handleSelectStudent(code: string) {
    if (row.code && row.code !== code) {
      editRow({ ...blankRow(classroom), code })
    } else {
      updateField('code', code)
    }
  }

  function parsePaste() {
    setError('')
    setPending([])
    try {
      setPending(reviewPastedPlans(paste, PASTE_LABELS, PASTE_KEYS, session.school_roster ? students : undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : '붙여넣은 내용을 확인하세요.')
    }
  }

  async function save(items: Row[], fromPaste = false) {
    const payload = JSON.stringify(items)
    if (retry.current?.payload !== payload) retry.current = { payload, id: crypto.randomUUID() }
    let response: { saved: number; items: Row[] }
    try {
      response = await apiRequest('evaluations', items, retry.current.id)
    } catch (err) {
      if (!fromPaste && err instanceof ApiError && err.status === 409) {
        const latest = await apiRequest<Row[]>('evaluations?classroom=' + encodeURIComponent(row.classroom))
        setConflict(latest.find(item => item.code === row.code && item.subject === row.subject))
      }
      throw err
    }
    setConflict(undefined)
    retry.current = undefined
    if (fromPaste) {
      setPending([])
      setPaste('')
    } else {
      setRow(response.items[0])
      setObsRows(parseTimelineText(response.items[0].observation))
      setDirty(false)
    }
    setSaved(previous => {
      const batch = new Map(previous.map(item => [JSON.stringify([item.code, item.subject]), item]))
      response.items.forEach(item => batch.set(JSON.stringify([item.code, item.subject]), item))
      return [...batch.values()]
    })
    setNotice(response.saved + '행을 저장했습니다.')
  }

  function toggleChoice(key: ResultKey, sentence: string, selected: boolean) {
    setDirty(true)
    const entries = checked[key] || []
    const next = selected ? [...new Set([...entries, sentence])] : entries.filter(v => v !== sentence)
    setChecked(old => ({ ...old, [key]: next }))
    setRow(old => {
      const lines = (old[key] || '').split('\n')
      return {
        ...old,
        [key]: selected
          ? [...new Set([...lines.filter(Boolean), sentence])].join('\n')
          : lines.filter(line => line !== sentence).join('\n'),
      }
    })
  }

  function applyAiDraft(mode: ApplyMode) {
    if (!choices) return
    const additions: Record<string, string> = {
      period_eval: choices.choices.period_eval.join('\n'),
      semester_eval: choices.choices.semester_eval.join('\n'),
    }
    setDirty(true)
    setRow(old => mergeInto(old, additions, mode) as Row)
    setNotice(mode === 'empty' ? 'AI 초안을 빈 칸에만 반영했습니다.' : 'AI 초안을 평가 칸 뒤에 덧붙였습니다.')
  }

  async function copyNeis(key: string, label: string) {
    await run(async () => {
      await apiRequest('evaluations/print-audit?format=copy', documentAccess)
      await navigator.clipboard.writeText(row[key] || '')
      setNotice(`${label} 문장을 클립보드에 복사했습니다.`)
    })
  }

  // 규칙 9: 앞 단계가 비어 있으면 노란 안내 1줄만 띄우고 입력은 막지 않음
  const stageHints: string[] = []
  if (!row.semester_goal.trim() || !row.goal.trim()) {
    stageHints.push('앞 단계(2학기 목표 또는 11-2월 목표)가 비어 있습니다. 먼저 평가 칸을 적을 수 있으나 AI 평가 초안은 목표 입력 후 실행됩니다.')
  } else if (!row.previous.trim()) {
    stageHints.push('앞 단계(8-10월 평가)가 비어 있습니다. 11-2월 평가는 작성할 수 있으나 2학기 평가 AI 초안에는 8-10월 근거가 필요합니다.')
  }

  return (
    <div>
      <div className="no-print">
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}

        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          {/* 학급 현황 & 붙여넣기 도구 */}
          <section>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontWeight: 700 }}>
                  학급
                  <select
                    value={classroom}
                    onChange={e => {
                      if (canLeave()) onClassroomChange(e.target.value)
                    }}
                    style={{ width: 'auto', minWidth: 110 }}
                  >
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
                <button type="button" disabled={!classWritable} onClick={() => editRow(blankRow(classroom))}>
                  새 평가 작성
                </button>
                {session.can_sync_roster && (
                  <button
                    type="button"
                    onClick={() =>
                      void run(async () => {
                        type Changes = { students: number; classes: number; added: number; moved: number; removed: number; confirmation: string }
                        const counts = await apiRequest<Changes>('classes/students/sync-pbst', {})
                        if (
                          (counts.moved || counts.removed) &&
                          !window.confirm(`추가 ${counts.added}명 · 학급 이동 ${counts.moved}명 · 재학 명단 제외 ${counts.removed}명입니다. 반영할까요?`)
                        ) {
                          return
                        }
                        if (counts.added || counts.moved || counts.removed) {
                          await apiRequest('classes/students/sync-pbst?apply=true&confirmation=' + counts.confirmation, {})
                        }
                        setNotice(`재학생 ${counts.students}명 · ${counts.classes}학급을 동기화했습니다.`)
                        setReload(v => v + 1)
                      })
                    }
                  >
                    PBST 재학생 명단 동기화
                  </button>
                )}
              </div>
              {session.school_roster && loadedClass === classroom && (
                <small style={{ color: '#475569' }}>
                  재학생 {students.length}명 · 평가 미작성{' '}
                  {students.filter(code => !saved.some(item => item.code === code && (item.period_eval || item.semester_eval))).length}명
                </small>
              )}
            </div>

            <details open>
              <summary style={{ cursor: 'pointer', fontWeight: 700, marginBottom: 8 }}>
                학급 작성 현황 ({loadedClass === classroom ? saved.length : 0}건)
              </summary>
              <table>
                <thead>
                  <tr>
                    <th>학생코드</th>
                    <th>과목·영역</th>
                    <th>11-2월 평가</th>
                    <th>2학기 평가</th>
                  </tr>
                </thead>
                <tbody>
                  {(loadedClass === classroom ? saved : []).map(item => (
                    <tr key={JSON.stringify([item.code, item.subject])}>
                      <td>
                        <button type="button" onClick={() => editRow(item)}>
                          {item.code}
                        </button>
                      </td>
                      <td>{item.subject}</td>
                      <td>{item.period_eval ? '작성' : '빈 칸'}</td>
                      <td>{item.semester_eval ? '작성' : '빈 칸'}</td>
                    </tr>
                  ))}
                  {session.school_roster &&
                    loadedClass === classroom &&
                    students
                      .filter(code => !saved.some(item => item.code === code))
                      .map(code => (
                        <tr key={code}>
                          <td>
                            {classWritable ? (
                              <button type="button" onClick={() => editRow({ ...blankRow(classroom), code })}>
                                {code}
                              </button>
                            ) : (
                              code
                            )}
                          </td>
                          <td>평가 미작성</td>
                          <td>빈 칸</td>
                          <td>빈 칸</td>
                        </tr>
                      ))}
                  {loadedClass === classroom && saved.length === 0 && (!session.school_roster || students.length === 0) && (
                    <tr>
                      <td colSpan={4} style={{ color: '#64748b' }}>
                        저장된 평가가 없습니다. 아래 양식 표에 바로 입력하거나 붙여넣기를 이용하세요.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </details>

            {classWritable && (
              <details style={{ marginTop: 10 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 700 }}>여러 명 붙여넣기 (기존 시트 열 복사)</summary>
                <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: 6 }}>
                  복사할 열 순서 — {PASTE_LABELS.join(' · ')}. 학생 이름 열을 먼저 지워 주세요.
                </p>
                <label>
                  탭으로 구분한 계획
                  <textarea
                    value={paste}
                    onChange={e => {
                      setPaste(e.target.value)
                      setPending([])
                    }}
                  />
                </label>
                <button type="button" disabled={loadedClass !== classroom} onClick={parsePaste}>
                  저장 전 확인
                </button>
                {pending.length > 0 && (
                  <>
                    <ul>
                      {pending.map((item, index) => (
                        <li key={index}>
                          {item.code} · {item.subject} ·{' '}
                          {saved.some(old => old.code === item.code && old.subject === item.subject) ? '기존 계획 수정' : '신규'}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className="primary"
                      disabled={loadedClass !== classroom}
                      onClick={() =>
                        void run(() =>
                          save(
                            pending.map(item => {
                              const existing = saved.find(c => c.code === item.code && c.subject === item.subject)
                              return { ...(existing ?? blankRow(classroom)), ...item.values, code: item.code, subject: item.subject }
                            }),
                            true,
                          ),
                        )
                      }
                    >
                      계획 {pending.length}행 저장
                    </button>
                  </>
                )}
              </details>
            )}
          </section>

          {/* AI 초안 도구 막대 (평가 칸이 있는 문서에만 배치) */}
          <section style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="primary"
                disabled={!canWrite || session.ai_mode === 'off' || (session.ai_mode === 'gemini' && !reviewed)}
                onClick={() =>
                  void run(async () => {
                    const result = await apiRequest<Choices>('evaluations/draft?reviewed=' + reviewed, row)
                    setChoices(result)
                  })
                }
              >
                AI로 평가 초안 고르기
              </button>
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                {MODE_LABELS[session.ai_mode]} · AI 결과는 아래 상자에서 확인한 뒤 <strong>빈 칸에만 반영 / 덧붙이기</strong>로 넣습니다.
              </span>
            </div>
            {session.ai_mode === 'gemini' && (
              <div style={{ marginTop: 8 }}>
                <details>
                  <summary style={{ cursor: 'pointer', fontSize: '0.84rem', fontWeight: 600 }}>외부로 보낼 내용 확인</summary>
                  {(
                    [
                      ['goal', '11-2월 목표'],
                      ['semester_goal', '2학기 목표'],
                      ['criteria', '평가 계획'],
                      ['observation', '11-2월 관찰'],
                      ['previous', '8-10월 평가'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <div key={k} style={{ marginTop: 4 }}>
                      <strong>{lbl}</strong>
                      <p style={{ whiteSpace: 'pre-wrap', margin: '2px 0' }}>
                        {(row[k] || '').replace(/(?<!\d)\d{4,}(?!\d)/g, '[번호 삭제]')}
                      </p>
                    </div>
                  ))}
                  <p style={{ fontSize: '0.8rem', color: '#64748b' }}>식별 가능한 표현이 있으면 아래 표 칸을 수정하세요.</p>
                </details>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 0, fontSize: '0.84rem' }}>
                  <input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} style={{ width: 'auto' }} />
                  Gemini로 보내는 목표·평가 계획·관찰·8-10월 평가에서 이름과 식별정보를 제거했습니다.
                </label>
              </div>
            )}
            {choices && (
              <AIBox
                title="관찰 근거로 고른 평가 초안"
                sections={[
                  { key: 'period_eval', label: '11-2월 평가 후보', items: choices.choices.period_eval },
                  { key: 'semester_eval', label: '2학기 평가 후보', items: choices.choices.semester_eval },
                ]}
                messages={choices.messages}
                disabled={!canWrite}
                onApply={applyAiDraft}
                onClose={() => setChoices(undefined)}
              />
            )}
          </section>

          {/* 1·3·4단계 AI 평가 도우미 워크플로우 */}
          <Eval2026AiWorkflow
            classroom={row.classroom}
            code={row.code}
            subject={row.subject}
            competency={row.competency}
            current={row.current}
            semesterGoal={row.semester_goal}
            goal={row.goal}
            previous={row.previous}
            content={row.content}
            method={row.method}
            criteria={row.criteria}
            obs11_2={row.observation}
            canWrite={canWrite}
            aiMode={session.ai_mode}
            onObs11_2Change={val => {
              setObsRows(parseTimelineText(val))
              updateField('observation', val)
            }}
            onApplyDraft={(periodEval, semesterEval, overwrite) => {
              setRow(prev => ({
                ...prev,
                period_eval: overwrite || !prev.period_eval.trim() ? periodEval : prev.period_eval,
                semester_eval: overwrite || !prev.semester_eval.trim() ? semesterEval : prev.semester_eval,
              }))
              setDirty(true)
              setNotice('경은학교 결재 스타일 평가 초안을 아래 평가 칸에 반영했습니다. 확인 후 저장하세요.')
            }}
          />

          {/* 문서 작성 시트 (작성 화면 = 인쇄 양식) */}
          <div style={sheetBox} data-doc-sheet="eval2026">
            <GuideBanner
              tip={
                <>
                  목표는 조건·행동·<strong>기준(5회 중 4회)</strong>으로 &lsquo;~한다&rsquo;, 평가 계획은{' '}
                  <strong>&lsquo;~하는가?&rsquo;</strong> 질문형, 평가는 <strong>관찰한 사실</strong>만 &lsquo;~함&rsquo;으로 씁니다.
                </>
              }
            />
            {row.code && (
              <div style={{ fontSize: '0.82rem', color: '#475569', marginBottom: 8 }}>
                현재 문서: <strong>{row.classroom}</strong> · 학생코드 <strong>{row.code}</strong> ·{' '}
                {row.subject || '과목 입력 전'} ·{' '}
                {historical ? '이전 재학 기록 (조회만 가능)' : dirty ? '저장 전 변경 있음' : row.revision ? '저장됨' : '새 평가'}
              </div>
            )}
            <StageNotice message={stageHints[0]} />
            <Eval2026Sheet
              row={row}
              obsRows={obsRows}
              edit={true}
              canWrite={canWrite}
              canExport={canExport}
              schoolRoster={session.school_roster}
              students={students}
              loadedClass={loadedClass}
              focus={focus}
              onFocus={setFocus}
              onUpdate={updateField}
              onSelectStudent={handleSelectStudent}
              onObsRowsChange={updateObsRows}
              onCopy={(k, lbl) => void copyNeis(k, lbl)}
              choices={choices}
              checked={checked}
              onToggleChoice={toggleChoice}
            />
          </div>

          {/* 충돌 비교 */}
          {conflict && (
            <section style={{ marginTop: 12, borderColor: '#f59e0b' }}>
              <h2>같은 평가의 최신 저장본이 있습니다</h2>
              <p>각 칸에서 내 입력을 유지하거나 최신 문장을 가져온 뒤 다시 저장하세요.</p>
              {[...EVAL2026_PLAN_FIELDS, EVAL2026_OBSERVATION_FIELD, ...EVAL2026_RESULT_FIELDS]
                .filter(f => row[f.key] !== conflict[f.key])
                .map(f => (
                  <div key={f.key} style={{ marginBottom: 10 }}>
                    <strong>{f.label.replace(/\n/g, ' ')}</strong>
                    <p>내 입력 · {row[f.key] || '빈 칸'}</p>
                    <p>최신 저장본 · {conflict[f.key] || '빈 칸'}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (f.key === 'observation') {
                          setObsRows(parseTimelineText(conflict[f.key]))
                        }
                        updateField(f.key, conflict[f.key])
                      }}
                    >
                      이 칸에 최신 내용 적용
                    </button>
                  </div>
                ))}
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setRow(old => ({ ...old, revision: conflict.revision }))
                  setConflict(undefined)
                  setDirty(true)
                  setError('')
                }}
              >
                비교 완료 · 현재 입력 유지
              </button>
            </section>
          )}

          {/* 하단 저장·미리보기 버튼 */}
          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="primary"
              disabled={!canWrite || !!conflict || loadedClass !== classroom}
              onClick={() => void run(() => save([row]))}
            >
              평가 저장
            </button>
            {session.school_roster && canWrite && (
              <button
                type="button"
                disabled={!row.code || !row.subject || !!paste || !!conflict || loadedClass !== classroom}
                onClick={() =>
                  void run(async () => {
                    await save([row])
                    const next = students.find(
                      code => code !== row.code && !saved.some(item => item.code === code && (item.period_eval || item.semester_eval)),
                    )
                    if (next) {
                      const existing = saved.find(item => item.code === next && item.subject === row.subject)
                      openRow(existing || { ...blankRow(classroom), code: next, subject: row.subject })
                      setNotice('저장했습니다. 다음 미작성 학생의 평가를 열었습니다.')
                    }
                  })
                }
              >
                저장 후 다음 미작성 학생
              </button>
            )}
            <button
              type="button"
              disabled={!canExport || !row.code || !row.subject}
              onClick={() => setPreview(v => !v)}
            >
              {preview ? '미리보기 닫기' : 'A4 미리보기 · 인쇄 · HWPX'}
            </button>
          </div>
        </fieldset>
      </div>

      {/* A4 인쇄 미리보기 (작성 화면 표와 동일한 Eval2026Sheet를 edit={false}로 렌더) */}
      <PrintPreview
        open={preview}
        title="2026학년도 2학기 개별화교육계획 평가서"
        filename={`2026_2학기_평가_${row.code}_${row.subject}`}
        onClose={() => setPreview(false)}
        onAuditPrint={() => apiRequest('evaluations/print-audit?format=print', documentAccess).then(() => undefined)}
        onAuditHwpx={() => apiRequest('evaluations/print-audit?format=hwpx', documentAccess).then(() => undefined)}
        onDone={setNotice}
      >
        <Eval2026Sheet
          row={row}
          obsRows={obsRows}
          edit={false}
          canWrite={false}
          canExport={canExport}
          schoolRoster={session.school_roster}
          students={students}
          loadedClass={loadedClass}
          focus={null}
        />
      </PrintPreview>
    </div>
  )
}
