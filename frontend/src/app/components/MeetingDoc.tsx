'use client'

import React, { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { Eval2026Session } from './Eval2026Doc'
import type { IepPlanRecord } from './IepDoc'
import {
  type DocFieldDef,
  docTableStyle,
  docTitleStyle,
  FootNote,
  formatTimelineText,
  GuideBanner,
  HintArea,
  type IepSemester,
  Inp,
  kDate,
  MEETING_FIELDS,
  MEETING_PARTICIPANT_ROLES,
  MEETING_TYPES,
  NaRow,
  noSplit,
  parseTimelineText,
  PrintPreview,
  RoleLegend,
  roleOpacity,
  sheetBox,
  StageNotice,
  tdBase,
  tdEdit,
  thBase,
  TimelineRows,
  type TimelineItem,
  today,
  writerMark,
  type WriterRole,
} from './doc'

export type MeetingRecord = {
  year: string
  semester: IepSemester
  classroom: string
  code: string
  meeting_type: (typeof MEETING_TYPES)[number]
  meeting_date: string
  participants: string[]
  timeline: string
  agenda: string
  subject_opinion: string
  guardian_opinion: string
  decision: string
  head_review: string
  saved_at?: string
}

const DOC_ROLES: readonly WriterRole[] = ['homeroom', 'subject', 'auto']

const blankMeeting = (
  classroom: string,
  year: string,
  semester: IepSemester,
  code: string,
  meetingType: (typeof MEETING_TYPES)[number],
): MeetingRecord => ({
  year,
  semester,
  classroom,
  code,
  meeting_type: meetingType,
  meeting_date: today(),
  participants: ['담임교사', '보호자'],
  timeline: '',
  agenda: '',
  subject_opinion: '',
  guardian_opinion: '',
  decision: '',
  head_review: '',
})

function MeetingSheet({
  record,
  timelineRows,
  edit,
  canWrite,
  canExport,
  schoolRoster,
  students,
  loadedClass,
  focus,
  onFocus,
  onSelectStudent,
  onChangeField,
  onChangeTimeline,
  onToggleParticipant,
  onCopy,
}: {
  record: MeetingRecord
  timelineRows: TimelineItem[]
  edit: boolean
  canWrite: boolean
  canExport: boolean
  schoolRoster: boolean
  students: string[]
  loadedClass: string
  focus: WriterRole | null
  onFocus?: (r: WriterRole | null) => void
  onSelectStudent?: (code: string) => void
  onChangeField?: (key: keyof MeetingRecord, value: string) => void
  onChangeTimeline?: (rows: TimelineItem[]) => void
  onToggleParticipant?: (role: string) => void
  onCopy?: (key: keyof MeetingRecord, label: string) => void
}) {
  const td = edit ? tdEdit : tdBase
  const canCopyField = canExport && /^[0-9]{4}$/.test(record.code)

  function renderFieldCell(def: DocFieldDef) {
    const key = def.key as keyof MeetingRecord
    const val = String(record[key] || '')
    if (def.kind === 'timeline') {
      return (
        <TimelineRows
          rows={timelineRows}
          onChange={next => onChangeTimeline?.(next)}
          hint={def.hint}
          bankKey={def.bankKey}
          edit={edit}
          readOnly={!canWrite}
          placeholder="협의 진행 순서대로 논의 내용을 한 줄씩 입력"
        />
      )
    }
    if (def.kind === 'na') {
      return (
        <NaRow
          value={val}
          onChange={v => onChangeField?.(key, v)}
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
        onChange={v => onChangeField?.(key, v)}
        hint={def.hint}
        bankKey={def.bankKey}
        edit={edit}
        readOnly={!canWrite}
        rows={def.rows || 3}
        neisLimit={def.neisLimit}
        showCopy={def.showCopy !== false}
        canCopy={canCopyField}
        onCopy={edit ? () => onCopy?.(key, def.label.replace(/\n/g, ' ')) : undefined}
        ariaLabel={def.label.replace(/\n/g, ' ')}
      />
    )
  }

  return (
    <>
      <h1 style={docTitleStyle}>개별화교육지원팀 협의록</h1>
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
            <td style={td}>
              {record.year}학년도 {record.semester}학기
            </td>
            <th style={thBase}>{writerMark('auto')}학급</th>
            <td style={td}>{record.classroom || '-'}</td>
          </tr>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'auto') }}>
            <th style={thBase}>{writerMark('auto')}학생코드 *</th>
            <td style={td}>
              {edit ? (
                schoolRoster ? (
                  <select
                    aria-label="학생코드"
                    value={record.code}
                    disabled={!canWrite || loadedClass !== record.classroom}
                    onChange={e => onSelectStudent?.(e.target.value)}
                    style={{ width: '100%', padding: '4px 6px', fontSize: '9.5pt', border: '1px dashed #93c5fd', background: '#f8fbff', borderRadius: 4 }}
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
                    onChange={v => onChangeField?.('code', v)}
                    readOnly={!canWrite}
                    maxLength={4}
                    inputMode="numeric"
                    placeholder="4자리 숫자 (예: 9001)"
                    ariaLabel="학생코드"
                  />
                )
              ) : (
                record.code || '-'
              )}
            </td>
            <th style={thBase}>{writerMark('homeroom')}협의 구분 / 일자 *</th>
            <td style={td}>
              {edit ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <select
                    aria-label="협의 구분"
                    value={record.meeting_type}
                    disabled={!canWrite}
                    onChange={e => onChangeField?.('meeting_type', e.target.value)}
                    style={{ flex: 1, minWidth: 130, padding: '4px 6px', fontSize: '9pt', border: '1px dashed #93c5fd', background: '#f8fbff', borderRadius: 4 }}
                  >
                    {MEETING_TYPES.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <Inp
                    type="date"
                    value={record.meeting_date}
                    onChange={v => onChangeField?.('meeting_date', v)}
                    readOnly={!canWrite}
                    width={136}
                    ariaLabel="협의일"
                  />
                </div>
              ) : (
                `${record.meeting_type} · ${kDate(record.meeting_date)}`
              )}
            </td>
          </tr>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'homeroom') }}>
            <th style={thBase}>{writerMark('homeroom')}참석 역할 *</th>
            <td style={td} colSpan={3}>
              {edit ? (
                <div style={{ display: 'flex', gap: '4px 12px', flexWrap: 'wrap' }}>
                  {MEETING_PARTICIPANT_ROLES.map(role => {
                    const checked = record.participants.includes(role)
                    return (
                      <label
                        key={role}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '9pt', marginBottom: 0, cursor: canWrite ? 'pointer' : 'default' }}
                      >
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={checked}
                          onChange={() => onToggleParticipant?.(role)}
                          style={{ width: 'auto', display: 'inline-block', margin: 0 }}
                        />
                        {role}
                      </label>
                    )
                  })}
                </div>
              ) : (
                MEETING_PARTICIPANT_ROLES.map(role => (
                  <span key={role} style={{ marginRight: 10, whiteSpace: 'nowrap' }}>
                    {record.participants.includes(role) ? '☑' : '☐'} {role}
                  </span>
                ))
              )}
            </td>
          </tr>

          {MEETING_FIELDS.map(def => (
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
      <div style={{ fontSize: '9pt', marginTop: 12, display: 'flex', justifyContent: 'flex-end', gap: 28, flexWrap: 'wrap' }}>
        <span>담임교사 : 　　　　 (인)</span>
        <span>과정부장 : 　　　　 (인)</span>
        <span>보호자 : 　　　　 (인)</span>
      </div>
      <FootNote text="참석자는 실명 대신 역할(담임·교과·보호자 등)로 기록합니다. 인쇄 후 서명란에 날인하여 보관합니다." />
    </>
  )
}

export default function MeetingDoc({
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
  const [meetingType, setMeetingType] = useState<(typeof MEETING_TYPES)[number]>('학기 초 수립 협의')
  const [code, setCode] = useState('')
  const [record, setRecord] = useState<MeetingRecord>(() => blankMeeting(classroom, '2027', '1', '', '학기 초 수립 협의'))
  const [timelineRows, setTimelineRows] = useState<TimelineItem[]>([{ date: today(), content: '' }])
  const [meetings, setMeetings] = useState<MeetingRecord[]>([])
  const [iepPlans, setIepPlans] = useState<IepPlanRecord[]>([])
  const [students, setStudents] = useState<string[]>([])
  const [loadedClass, setLoadedClass] = useState('')
  const [focus, setFocus] = useState<WriterRole | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState(false)
  const [reload, setReload] = useState(0)

  const canWrite = session.access.write.includes(classroom)
  const canExport = session.access.export.includes(classroom)

  useEffect(() => {
    setCode('')
    setRecord(blankMeeting(classroom, year, semester, '', meetingType))
    setTimelineRows([{ date: today(), content: '' }])
    setDirty(false)
    setPreview(false)
  }, [classroom, year]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true
    setLoadedClass('')
    if (classroom) {
      Promise.all([
        apiRequest<MeetingRecord[]>(`meetings?classroom=${encodeURIComponent(classroom)}&year=${year}`),
        apiRequest<IepPlanRecord[]>(`iep/plans?classroom=${encodeURIComponent(classroom)}&year=${year}`),
        apiRequest<{ students: string[] }>(`class-workspace?classroom=${encodeURIComponent(classroom)}`),
      ])
        .then(([list, plans, ws]) => {
          if (!active) return
          setMeetings(list)
          setIepPlans(plans)
          setStudents(ws.students)
          setLoadedClass(classroom)
        })
        .catch(err => {
          if (active) setError(err instanceof Error ? err.message : '협의록 목록을 불러오지 못했습니다.')
        })
    }
    return () => {
      active = false
    }
  }, [classroom, year, reload])

  function loadSelection(nextCode: string, nextSem: IepSemester, nextType: (typeof MEETING_TYPES)[number]) {
    if (dirty && !window.confirm('저장하지 않은 협의록이 있습니다. 이동할까요?')) return
    setCode(nextCode)
    setSemester(nextSem)
    setMeetingType(nextType)
    const found = meetings.find(m => m.code === nextCode && m.semester === nextSem && m.meeting_type === nextType)
    const nextRec = found ? structuredClone(found) : blankMeeting(classroom, year, nextSem, nextCode, nextType)
    setRecord(nextRec)
    setTimelineRows(parseTimelineText(nextRec.timeline))
    setDirty(false)
    setPreview(false)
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

  function updateField(key: keyof MeetingRecord, value: string) {
    if (key === 'code') setCode(value)
    if (key === 'meeting_type') {
      loadSelection(code, semester, value as (typeof MEETING_TYPES)[number])
      return
    }
    setDirty(true)
    setRecord(old => ({ ...old, [key]: value }))
  }

  function updateTimeline(rows: TimelineItem[]) {
    setTimelineRows(rows)
    setDirty(true)
    setRecord(old => ({ ...old, timeline: formatTimelineText(rows) }))
  }

  function toggleParticipant(role: string) {
    setDirty(true)
    setRecord(old => ({
      ...old,
      participants: old.participants.includes(role)
        ? old.participants.filter(r => r !== role)
        : [...old.participants, role],
    }))
  }

  async function saveMeeting() {
    if (!/^[0-9]{4}$/.test(record.code)) {
      setError('4자리 학생코드를 선택하거나 입력하세요.')
      return
    }
    await run(async () => {
      const saved = await apiRequest<MeetingRecord>('meetings', record)
      setRecord(saved)
      setTimelineRows(parseTimelineText(saved.timeline))
      setMeetings(prev => [
        ...prev.filter(m => !(m.code === saved.code && m.semester === saved.semester && m.meeting_type === saved.meeting_type)),
        saved,
      ])
      setDirty(false)
      setNotice(`학생코드 ${saved.code} · ${saved.meeting_type} 협의록을 저장했습니다.`)
    })
  }

  async function copyNeis(key: keyof MeetingRecord, label: string) {
    await run(async () => {
      await apiRequest('documents/print-audit', { doc: 'meeting', classroom, code: record.code, format: 'copy' })
      await navigator.clipboard.writeText(String(record[key] || ''))
      setNotice(`${label} 내용을 클립보드에 복사했습니다.`)
    })
  }

  const hasIepForStudent = record.code && iepPlans.some(p => p.code === record.code && p.semester === record.semester)

  return (
    <div>
      <div className="no-print">
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}

        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          <section>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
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
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontWeight: 700 }}>
                학기
                <select
                  value={semester}
                  onChange={e => loadSelection(code, e.target.value as IepSemester, meetingType)}
                  style={{ width: 'auto' }}
                >
                  <option value="1">1학기</option>
                  <option value="2">2학기</option>
                </select>
              </label>
              <button type="button" onClick={() => setReload(v => v + 1)}>
                목록 새로고침
              </button>
            </div>

            {meetings.length > 0 && (
              <details open>
                <summary style={{ cursor: 'pointer', fontWeight: 700 }}>저장된 협의록 ({meetings.length}건)</summary>
                <table style={{ marginTop: 6 }}>
                  <thead>
                    <tr>
                      <th>학생코드</th>
                      <th>학기</th>
                      <th>협의 구분</th>
                      <th>협의일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meetings.map(m => (
                      <tr key={`${m.code}-${m.semester}-${m.meeting_type}`}>
                        <td>
                          <button type="button" onClick={() => loadSelection(m.code, m.semester, m.meeting_type)}>
                            {m.code}
                          </button>
                        </td>
                        <td>{m.semester}학기</td>
                        <td>{m.meeting_type}</td>
                        <td>{kDate(m.meeting_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
          </section>

          <div style={sheetBox} data-doc-sheet="meeting">
            <GuideBanner
              tip={
                <>
                  협의 경위는 <strong>날짜와 협의 내용</strong>을 사실대로 적고, 결정 사항은{' '}
                  <strong>담당·지원 방법·확인 시기</strong>가 드러나게 <strong>&lsquo;~함.&rsquo;</strong>으로 씁니다.
                </>
              }
            />
            <StageNotice
              message={
                !hasIepForStudent
                  ? `앞 단계(${semester}학기 IEP 계획)가 아직 저장되지 않았습니다. 협의록을 먼저 작성할 수 있습니다.`
                  : undefined
              }
            />
            <MeetingSheet
              record={record}
              timelineRows={timelineRows}
              edit={true}
              canWrite={canWrite}
              canExport={canExport}
              schoolRoster={session.school_roster}
              students={students}
              loadedClass={loadedClass}
              focus={focus}
              onFocus={setFocus}
              onSelectStudent={c => loadSelection(c, semester, meetingType)}
              onChangeField={updateField}
              onChangeTimeline={updateTimeline}
              onToggleParticipant={toggleParticipant}
              onCopy={(k, lbl) => void copyNeis(k, lbl)}
            />
          </div>

          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="primary" disabled={!canWrite} onClick={() => void saveMeeting()}>
              협의록 저장
            </button>
            <button
              type="button"
              disabled={!canExport || !/^[0-9]{4}$/.test(record.code)}
              onClick={() => setPreview(v => !v)}
            >
              {preview ? '미리보기 닫기' : 'A4 미리보기 · 인쇄 · HWPX'}
            </button>
          </div>
        </fieldset>
      </div>

      <PrintPreview
        open={preview}
        title="개별화교육지원팀 협의록"
        filename={`${record.year}_${record.semester}학기_협의록_${record.code}_${record.meeting_type}`}
        onClose={() => setPreview(false)}
        onAuditPrint={() => apiRequest('documents/print-audit', { doc: 'meeting', classroom, code: record.code, format: 'print' }).then(() => undefined)}
        onAuditHwpx={() => apiRequest('documents/print-audit', { doc: 'meeting', classroom, code: record.code, format: 'hwpx' }).then(() => undefined)}
        onDone={setNotice}
      >
        <MeetingSheet
          record={record}
          timelineRows={timelineRows}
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
