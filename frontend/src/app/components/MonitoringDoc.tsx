'use client'

import React, { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { Eval2026Session } from './Eval2026Doc'
import type { IepPlanRecord } from './IepDoc'
import MonitoringTrendChart from './MonitoringTrendChart'
import {
  docTableStyle,
  docTitleStyle,
  emptyTrialRow,
  FootNote,
  GuideBanner,
  IEP_DOMAINS,
  IEP_PERIODS_BY_SEMESTER,
  type IepDomain,
  type IepPeriod,
  type IepSemester,
  Inp,
  MONITORING_TAIL_FIELDS,
  NaRow,
  noSplit,
  PrintPreview,
  RoleLegend,
  roleOpacity,
  sheetBox,
  StageNotice,
  summarizeTrials,
  tdBase,
  tdEdit,
  thBase,
  TrialRows,
  type TrialRow,
  writerMark,
  type WriterRole,
} from './doc'

export type MonitoringRecord = {
  year: string
  semester: IepSemester
  classroom: string
  code: string
  domain: IepDomain
  period: IepPeriod
  criterion_pct: number
  rows: TrialRow[]
  adjustment_note: string
  saved_at?: string
}

const DOC_ROLES: readonly WriterRole[] = ['homeroom', 'subject', 'auto']

const blankMonitoring = (
  classroom: string,
  year: string,
  semester: IepSemester,
  code: string,
  domain: IepDomain,
  period: IepPeriod,
): MonitoringRecord => ({
  year,
  semester,
  classroom,
  code,
  domain,
  period,
  criterion_pct: 80,
  rows: [emptyTrialRow()],
  adjustment_note: '',
})

function MonitoringSheet({
  record,
  linkedGoal,
  edit,
  canWrite,
  schoolRoster,
  students,
  loadedClass,
  focus,
  onFocus,
  onSelectStudent,
  onChangeCode,
  onChangeCriterion,
  onChangeRows,
  onChangeNote,
}: {
  record: MonitoringRecord
  linkedGoal: string
  edit: boolean
  canWrite: boolean
  schoolRoster: boolean
  students: string[]
  loadedClass: string
  focus: WriterRole | null
  onFocus?: (r: WriterRole | null) => void
  onSelectStudent?: (code: string) => void
  onChangeCode?: (code: string) => void
  onChangeCriterion?: (pct: number) => void
  onChangeRows?: (rows: TrialRow[]) => void
  onChangeNote?: (val: string) => void
}) {
  const td = edit ? tdEdit : tdBase
  const noteDef = MONITORING_TAIL_FIELDS[0]

  return (
    <>
      <h1 style={docTitleStyle}>
        {record.year}학년도 {record.semester}학기 IEP 목표 모니터링 시행기록
      </h1>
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
              {record.year}학년도 {record.semester}학기 ({record.period})
            </td>
            <th style={thBase}>{writerMark('auto')}학급 / 영역</th>
            <td style={td}>
              {record.classroom || '-'} · <strong>{record.domain}</strong>
            </td>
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
                    onChange={v => onChangeCode?.(v)}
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
            <th style={thBase}>{writerMark('auto')}목표 준거 (%)</th>
            <td style={td}>
              {edit ? (
                <select
                  aria-label="목표 준거"
                  value={String(record.criterion_pct)}
                  disabled={!canWrite}
                  onChange={e => onChangeCriterion?.(Number(e.target.value))}
                  style={{ width: '100%', padding: '4px 6px', fontSize: '9.5pt', border: '1px dashed #93c5fd', background: '#f8fbff', borderRadius: 4 }}
                >
                  {[60, 70, 75, 80, 85, 90, 100].map(v => (
                    <option key={v} value={v}>
                      {v}% ({v === 80 ? '5회 중 4회' : v === 60 ? '5회 중 3회' : v === 100 ? '5회 중 5회' : `${v}% 기준`})
                    </option>
                  ))}
                </select>
              ) : (
                `${record.criterion_pct}%`
              )}
            </td>
          </tr>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'homeroom') }}>
            <th style={thBase}>{writerMark('homeroom')}연계 기간 목표</th>
            <td style={td} colSpan={3}>
              {linkedGoal ? (
                <div style={{ whiteSpace: 'pre-wrap' }}>{linkedGoal}</div>
              ) : (
                <span style={{ color: '#64748b' }}>IEP 작성 탭에서 이 영역·기간 목표를 입력하면 자동으로 표시됩니다.</span>
              )}
            </td>
          </tr>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, 'subject') }}>
            <th style={thBase}>
              {writerMark('subject')}시행기록 *<div style={{ fontWeight: 400, fontSize: '7.8pt' }}>T1~T5 · 촉진 · 의사소통</div>
            </th>
            <td style={td} colSpan={3}>
              <TrialRows
                rows={record.rows}
                onChange={next => onChangeRows?.(next)}
                criterionPct={record.criterion_pct}
                edit={edit}
                readOnly={!canWrite}
              />
            </td>
          </tr>
          <tr style={{ ...noSplit, ...roleOpacity(edit, focus, noteDef.writer) }}>
            <th style={thBase}>
              {writerMark(noteDef.writer)}
              {noteDef.label}
            </th>
            <td style={td} colSpan={3}>
              <NaRow
                value={record.adjustment_note}
                onChange={v => onChangeNote?.(v)}
                hint={noteDef.hint}
                bankKey={noteDef.bankKey}
                edit={edit}
                readOnly={!canWrite}
                ariaLabel="촉진 수정·지원 메모"
              />
            </td>
          </tr>
        </tbody>
      </table>
      <FootNote text="이 시행기록은 IEP 기간 평가 및 학기 평가 AI 초안의 근거 자료로 사용됩니다." />
    </>
  )
}

export default function MonitoringDoc({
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
  const [period, setPeriod] = useState<IepPeriod>('3-4월')
  const [domain, setDomain] = useState<IepDomain>('의사소통')
  const [code, setCode] = useState('')
  const [record, setRecord] = useState<MonitoringRecord>(() => blankMonitoring(classroom, '2027', '1', '', '의사소통', '3-4월'))
  const [savedList, setSavedList] = useState<MonitoringRecord[]>([])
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
    setRecord(blankMonitoring(classroom, year, semester, '', domain, period))
    setDirty(false)
    setPreview(false)
  }, [classroom, year]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true
    setLoadedClass('')
    if (classroom) {
      Promise.all([
        apiRequest<MonitoringRecord[]>(`monitoring/trials?classroom=${encodeURIComponent(classroom)}&year=${year}`),
        apiRequest<IepPlanRecord[]>(`iep/plans?classroom=${encodeURIComponent(classroom)}&year=${year}`),
        apiRequest<{ students: string[] }>(`class-workspace?classroom=${encodeURIComponent(classroom)}`),
      ])
        .then(([trials, plans, ws]) => {
          if (!active) return
          setSavedList(trials)
          setIepPlans(plans)
          setStudents(ws.students)
          setLoadedClass(classroom)
        })
        .catch(err => {
          if (active) setError(err instanceof Error ? err.message : '모니터링 자료를 불러오지 못했습니다.')
        })
    }
    return () => {
      active = false
    }
  }, [classroom, year, reload])

  function loadSelection(nextCode: string, nextSem: IepSemester, nextDomain: IepDomain, nextPeriod: IepPeriod) {
    if (dirty && !window.confirm('저장하지 않은 시행기록이 있습니다. 이동할까요?')) return
    setCode(nextCode)
    setSemester(nextSem)
    setDomain(nextDomain)
    setPeriod(nextPeriod)
    const found = savedList.find(
      item => item.code === nextCode && item.semester === nextSem && item.domain === nextDomain && item.period === nextPeriod,
    )
    setRecord(
      found
        ? { ...found, rows: found.rows.length ? structuredClone(found.rows) : [emptyTrialRow()] }
        : blankMonitoring(classroom, year, nextSem, nextCode, nextDomain, nextPeriod),
    )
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

  async function saveTrials() {
    if (!/^[0-9]{4}$/.test(record.code)) {
      setError('4자리 학생코드를 선택하거나 입력하세요.')
      return
    }
    await run(async () => {
      const saved = await apiRequest<MonitoringRecord>('monitoring/trials', record)
      setRecord(saved)
      setSavedList(prev => [
        ...prev.filter(
          x => !(x.code === saved.code && x.semester === saved.semester && x.domain === saved.domain && x.period === saved.period),
        ),
        saved,
      ])
      setDirty(false)
      setNotice(`학생코드 ${saved.code} · ${saved.domain}(${saved.period}) 시행기록을 저장했습니다.`)
    })
  }

  const matchedPlan = iepPlans.find(p => p.code === record.code && p.semester === record.semester && p.domain === record.domain)
  const linkedGoal = matchedPlan?.periods?.[record.period]?.goal?.trim() || ''
  const summary = summarizeTrials(record.rows, record.criterion_pct)

  async function copySummary() {
    await run(async () => {
      await apiRequest('documents/print-audit', { doc: 'monitoring', classroom, code: record.code, format: 'copy' })
      await navigator.clipboard.writeText(summary.summarySentence)
      setNotice('시행기록 요약 문장을 클립보드에 복사했습니다.')
    })
  }

  const periodsForSem = IEP_PERIODS_BY_SEMESTER[semester] as readonly IepPeriod[]

  return (
    <div>
      <div className="no-print">
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}

        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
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
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontWeight: 700 }}>
                학기
                <select
                  value={semester}
                  onChange={e => {
                    const nextSem = e.target.value as IepSemester
                    const firstP = IEP_PERIODS_BY_SEMESTER[nextSem][0] as IepPeriod
                    loadSelection(code, nextSem, domain, firstP)
                  }}
                  style={{ width: 'auto' }}
                >
                  <option value="1">1학기</option>
                  <option value="2">2학기</option>
                </select>
              </label>
              <div style={{ display: 'inline-flex', gap: 4 }}>
                {periodsForSem.map(p => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={period === p}
                    onClick={() => loadSelection(code, semester, domain, p)}
                    style={{
                      margin: 0,
                      background: period === p ? '#173855' : '#fff',
                      color: period === p ? '#fff' : '#173855',
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setReload(v => v + 1)}>
                목록 새로고침
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {IEP_DOMAINS.map(d => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={domain === d}
                  onClick={() => loadSelection(code, semester, d, period)}
                  style={{
                    margin: 0,
                    background: domain === d ? '#173855' : '#fff',
                    color: domain === d ? '#fff' : '#173855',
                  }}
                >
                  {d}
                </button>
              ))}
            </div>

            {savedList.length > 0 && (
              <details style={{ marginTop: 10 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 700 }}>저장된 시행기록 현황 ({savedList.length}건)</summary>
                <table style={{ marginTop: 6 }}>
                  <thead>
                    <tr>
                      <th>학생코드</th>
                      <th>영역</th>
                      <th>기간</th>
                      <th>달성률</th>
                      <th>성취 상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {savedList.map(item => {
                      const s = summarizeTrials(item.rows, item.criterion_pct)
                      return (
                        <tr key={`${item.code}-${item.semester}-${item.domain}-${item.period}`}>
                          <td>
                            <button type="button" onClick={() => loadSelection(item.code, item.semester, item.domain, item.period)}>
                              {item.code}
                            </button>
                          </td>
                          <td>{item.domain}</td>
                          <td>
                            {item.semester}학기 {item.period}
                          </td>
                          <td>{s.rate === null ? '-' : `${s.rate}%`}</td>
                          <td>{s.status}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </details>
            )}
          </section>

          <MonitoringTrendChart
            rows={record.rows}
            criterionPct={record.criterion_pct}
            domain={record.domain}
            period={record.period}
            code={record.code}
          />

          <div style={sheetBox} data-doc-sheet="monitoring">
            <GuideBanner
              tip={
                <>
                  시도별 <strong>O/X</strong>, <strong>촉진 수준(1~5)</strong>, <strong>의사소통 방식</strong>을 사실대로
                  기록합니다. 달성률과 성취 상태는 기록된 시행만으로 자동 계산됩니다.
                </>
              }
            />
            <StageNotice
              message={
                !linkedGoal
                  ? `앞 단계(IEP ${domain} ${period} 목표)가 비어 있습니다. 목표 입력 전에도 시행기록을 먼저 남길 수 있습니다.`
                  : undefined
              }
            />
            <MonitoringSheet
              record={record}
              linkedGoal={linkedGoal}
              edit={true}
              canWrite={canWrite}
              schoolRoster={session.school_roster}
              students={students}
              loadedClass={loadedClass}
              focus={focus}
              onFocus={setFocus}
              onSelectStudent={c => loadSelection(c, semester, domain, period)}
              onChangeCode={c => {
                setCode(c)
                setDirty(true)
                setRecord(old => ({ ...old, code: c }))
              }}
              onChangeCriterion={pct => {
                setDirty(true)
                setRecord(old => ({ ...old, criterion_pct: pct }))
              }}
              onChangeRows={rows => {
                setDirty(true)
                setRecord(old => ({ ...old, rows }))
              }}
              onChangeNote={val => {
                setDirty(true)
                setRecord(old => ({ ...old, adjustment_note: val }))
              }}
            />
          </div>

          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="primary" disabled={!canWrite} onClick={() => void saveTrials()}>
              시행기록 저장
            </button>
            <button
              type="button"
              disabled={!canExport || !/^[0-9]{4}$/.test(record.code) || summary.sessions === 0}
              onClick={() => void copySummary()}
            >
              요약 문장 나이스 복사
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
        title={`${record.year}학년도 ${record.semester}학기 IEP 모니터링 시행기록`}
        filename={`${record.year}_${record.semester}학기_시행기록_${record.code}_${record.domain}_${record.period}`}
        onClose={() => setPreview(false)}
        onAuditPrint={() => apiRequest('documents/print-audit', { doc: 'monitoring', classroom, code: record.code, format: 'print' }).then(() => undefined)}
        onAuditHwpx={() => apiRequest('documents/print-audit', { doc: 'monitoring', classroom, code: record.code, format: 'hwpx' }).then(() => undefined)}
        onDone={setNotice}
      >
        <MonitoringSheet
          record={record}
          linkedGoal={linkedGoal}
          edit={false}
          canWrite={false}
          schoolRoster={session.school_roster}
          students={students}
          loadedClass={loadedClass}
          focus={null}
        />
      </PrintPreview>
    </div>
  )
}
