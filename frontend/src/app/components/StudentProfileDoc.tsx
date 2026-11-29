'use client'

import React, { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { Eval2026Session } from './Eval2026Doc'
import {
  type DocFieldDef,
  docTableStyle,
  docTitleStyle,
  FootNote,
  GuideBanner,
  HintArea,
  Inp,
  kDate,
  NaRow,
  noSplit,
  PrintPreview,
  RoleLegend,
  roleOpacity,
  sheetBox,
  STUDENT_PROFILE_FIELDS,
  tdBase,
  tdEdit,
  thBase,
  today,
  writerMark,
  type WriterRole,
} from './doc'

export type StudentProfileRecord = {
  year: string
  classroom: string
  code: string
  learning: string
  comm: string
  life: string
  health: string
  guide: string
  notes: string
  guardian: string
  updated_date: string
  saved_at?: string
}

const DOC_ROLES: readonly WriterRole[] = ['homeroom', 'auto']

const blankProfile = (classroom: string, year = '2027', code = ''): StudentProfileRecord => ({
  year,
  classroom,
  code,
  learning: '',
  comm: '',
  life: '',
  health: '',
  guide: '',
  notes: '',
  guardian: '',
  updated_date: today(),
})

function StudentProfileSheet({
  record,
  edit,
  canWrite,
  canExport,
  schoolRoster,
  students,
  loadedClass,
  focus,
  onFocus,
  onChange,
  onSelectStudent,
  onCopy,
}: {
  record: StudentProfileRecord
  edit: boolean
  canWrite: boolean
  canExport: boolean
  schoolRoster: boolean
  students: string[]
  loadedClass: string
  focus: WriterRole | null
  onFocus?: (r: WriterRole | null) => void
  onChange?: (key: keyof StudentProfileRecord, value: string) => void
  onSelectStudent?: (code: string) => void
  onCopy?: (key: keyof StudentProfileRecord, label: string) => void
}) {
  const td = edit ? tdEdit : tdBase
  const canCopyField = canExport && /^[0-9]{4}$/.test(record.code)

  function renderCell(def: DocFieldDef) {
    const key = def.key as keyof StudentProfileRecord
    const val = String(record[key] || '')
    if (def.kind === 'na') {
      return (
        <NaRow
          value={val}
          onChange={v => onChange?.(key, v)}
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
        onChange={v => onChange?.(key, v)}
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
      <h1 style={docTitleStyle}>개별화교육계획(IEP) 학생 특성 요약</h1>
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
            <th style={thBase}>{writerMark('auto')}학년도</th>
            <td style={td}>{record.year}학년도</td>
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
                    onChange={v => onChange?.('code', v)}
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
            <th style={thBase}>{writerMark('auto')}작성일</th>
            <td style={td}>
              {edit ? (
                <Inp
                  type="date"
                  value={record.updated_date}
                  onChange={v => onChange?.('updated_date', v)}
                  readOnly={!canWrite}
                  ariaLabel="작성일"
                />
              ) : (
                kDate(record.updated_date)
              )}
            </td>
          </tr>

          {STUDENT_PROFILE_FIELDS.map(def => (
            <tr key={def.key} style={{ ...noSplit, ...roleOpacity(edit, focus, def.writer) }}>
              <th style={thBase}>
                {writerMark(def.writer)}
                {def.label}
                {def.required ? ' *' : ''}
              </th>
              <td style={td} colSpan={3}>
                {renderCell(def)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <FootNote text="학생 실명·생년월일·진단명·연락처는 저장하지 않습니다. 4자리 학생코드로만 관리합니다." />
    </>
  )
}

export default function StudentProfileDoc({
  session,
  classroom,
  onClassroomChange,
}: {
  session: Eval2026Session
  classroom: string
  onClassroomChange: (cls: string) => void
}) {
  const [year, setYear] = useState('2027')
  const [record, setRecord] = useState<StudentProfileRecord>(() => blankProfile(classroom, '2027'))
  const [profiles, setProfiles] = useState<StudentProfileRecord[]>([])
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
    setRecord(blankProfile(classroom, year))
    setDirty(false)
    setPreview(false)
  }, [classroom, year])

  useEffect(() => {
    let active = true
    setLoadedClass('')
    if (classroom) {
      Promise.all([
        apiRequest<StudentProfileRecord[]>(`student-profiles?classroom=${encodeURIComponent(classroom)}&year=${year}`),
        apiRequest<{ students: string[] }>(`class-workspace?classroom=${encodeURIComponent(classroom)}`),
      ])
        .then(([list, ws]) => {
          if (!active) return
          setProfiles(list)
          setStudents(ws.students)
          setLoadedClass(classroom)
        })
        .catch(err => {
          if (active) setError(err instanceof Error ? err.message : '학생 특성 목록을 불러오지 못했습니다.')
        })
    }
    return () => {
      active = false
    }
  }, [classroom, year, reload])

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

  function selectStudent(code: string) {
    if (dirty && !window.confirm('저장하지 않은 입력이 있습니다. 다른 학생을 열까요?')) return
    const existing = profiles.find(p => p.code === code)
    setRecord(existing ? { ...existing, updated_date: existing.updated_date || today() } : blankProfile(classroom, year, code))
    setDirty(false)
    setPreview(false)
  }

  function updateField(key: keyof StudentProfileRecord, value: string) {
    setDirty(true)
    setRecord(old => ({ ...old, [key]: value }))
  }

  async function saveProfile() {
    if (!/^[0-9]{4}$/.test(record.code)) {
      setError('4자리 학생코드를 선택하거나 입력하세요.')
      return
    }
    await run(async () => {
      const saved = await apiRequest<StudentProfileRecord>('student-profiles', record)
      setRecord(saved)
      setProfiles(prev => {
        const next = prev.filter(p => p.code !== saved.code)
        return [...next, saved].sort((a, b) => a.code.localeCompare(b.code))
      })
      setDirty(false)
      setNotice(`학생코드 ${saved.code} 특성 요약을 저장했습니다.`)
    })
  }

  async function copyNeis(key: keyof StudentProfileRecord, label: string) {
    await run(async () => {
      await apiRequest('documents/print-audit', { doc: 'profile', classroom, code: record.code, format: 'copy' })
      await navigator.clipboard.writeText(String(record[key] || ''))
      setNotice(`${label} 내용을 클립보드에 복사했습니다.`)
    })
  }

  const allCodes = [...new Set([...students, ...profiles.map(p => p.code)])].sort()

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
              <button type="button" onClick={() => setReload(v => v + 1)}>
                목록 새로고침
              </button>
              <button type="button" disabled={!canWrite} onClick={() => { setRecord(blankProfile(classroom, year)); setDirty(false); setPreview(false) }}>
                새 학생 작성
              </button>
            </div>

            <details open>
              <summary style={{ cursor: 'pointer', fontWeight: 700, marginBottom: 6 }}>
                학급 학생 특성 현황 (작성 {profiles.length}명 / 대상 {allCodes.length}명)
              </summary>
              <table>
                <thead>
                  <tr>
                    <th>학생코드</th>
                    <th>학습면</th>
                    <th>의사소통면</th>
                    <th>생활면</th>
                    <th>건강·안전면</th>
                  </tr>
                </thead>
                <tbody>
                  {allCodes.map(code => {
                    const p = profiles.find(item => item.code === code)
                    return (
                      <tr key={code}>
                        <td>
                          <button type="button" onClick={() => selectStudent(code)}>
                            {code}
                          </button>
                        </td>
                        <td>{p?.learning ? '작성' : '빈 칸'}</td>
                        <td>{p?.comm ? '작성' : '빈 칸'}</td>
                        <td>{p?.life ? '작성' : '빈 칸'}</td>
                        <td>{p?.health ? '작성' : '빈 칸'}</td>
                      </tr>
                    )
                  })}
                  {allCodes.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ color: '#64748b' }}>
                        저장된 학생 특성이 없습니다. 아래 표에서 4자리 학생코드를 입력해 시작하세요.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </details>
          </section>

          <div style={sheetBox} data-doc-sheet="profile">
            <GuideBanner
              tip={
                <>
                  이름·진단명·연락처는 적지 말고, <strong>현재 할 수 있는 행동</strong>과{' '}
                  <strong>필요한 지원</strong>을 <strong>&lsquo;~함.&rsquo;</strong>으로 씁니다.
                </>
              }
            />
            <StudentProfileSheet
              record={record}
              edit={true}
              canWrite={canWrite}
              canExport={canExport}
              schoolRoster={session.school_roster}
              students={students}
              loadedClass={loadedClass}
              focus={focus}
              onFocus={setFocus}
              onChange={updateField}
              onSelectStudent={selectStudent}
              onCopy={(k, lbl) => void copyNeis(k, lbl)}
            />
          </div>

          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="primary" disabled={!canWrite} onClick={() => void saveProfile()}>
              학생 특성 저장
            </button>
            <button type="button" disabled={!canExport || !/^[0-9]{4}$/.test(record.code)} onClick={() => setPreview(v => !v)}>
              {preview ? '미리보기 닫기' : 'A4 미리보기 · 인쇄 · HWPX'}
            </button>
          </div>
        </fieldset>
      </div>

      <PrintPreview
        open={preview}
        title="개별화교육계획 학생 특성 요약"
        filename={`${record.year}_학생특성요약_${record.code}`}
        onClose={() => setPreview(false)}
        onAuditPrint={() => apiRequest('documents/print-audit', { doc: 'profile', classroom, code: record.code, format: 'print' }).then(() => undefined)}
        onAuditHwpx={() => apiRequest('documents/print-audit', { doc: 'profile', classroom, code: record.code, format: 'hwpx' }).then(() => undefined)}
        onDone={setNotice}
      >
        <StudentProfileSheet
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
    </div>
  )
}
