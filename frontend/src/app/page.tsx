'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { downloadHwpxFromDom } from './lib/hwpx'
import ObservationGuide from './ObservationGuide'
import { reviewPastedPlans } from './lib/tsv'

const plan = [
  ['competency', '학기 핵심 지도 역량'], ['current', '학기 현행수준'], ['semester_goal', '2학기 목표'],
  ['goal', '11-2월 목표'], ['content', '내용'], ['method', '방법'], ['criteria', '평가 계획'], ['previous', '8-10월 평가'],
] as const
const results = [['period_eval', '11-2월 평가'], ['semester_eval', '2학기 평가']] as const
type Result = typeof results[number][0]
type Row = Record<string, string> & { classroom: string; code: string; subject: string; revision: string }
type PendingRow = Pick<Row, 'code' | 'subject'> & { values: Record<string, string> }
type Mode = 'off' | 'mock' | 'gemini'
type Access = Record<'read' | 'write' | 'export', string[]>
type Session = { classes: string[]; ai_mode: Mode; access: Access; school_roster: boolean; can_sync_roster: boolean }
const noAccess: Access = { read: [], write: [], export: [] }
type Choices = { choices: Record<Result, string[]>; messages: Record<Result, string> }
const modeLabels: Record<Mode, string> = { off: 'AI 꺼짐 · 직접 작성 가능', mock: 'Mock AI · 로컬 테스트', gemini: 'Gemini API · 외부 전송' }
const names = ['학생코드', '과목 또는 영역', ...plan.map(([, label]) => label)]
const importKeys = ['code', 'subject', ...plan.map(([key]) => key)]
const blank = (classroom: string): Row => ({ classroom, code: '', subject: '', observation: '', revision: '', ...Object.fromEntries([...plan, ...results].map(([key]) => [key, ''])) })

class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

async function request<T>(path: string, body?: unknown, requestId?: string): Promise<T> {
  const response = await fetch('/api/v1/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(requestId ? { 'Request-Id': requestId } : {}) }, body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('서버에 연결하지 못했습니다. 입력을 유지했습니다. 연결이 복구되면 같은 내용으로 다시 시도하세요.')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, typeof data?.detail === 'string' ? data.detail : '서버 응답을 확인하지 못했습니다. 입력을 유지했습니다.')
  return data
}

export default function Home() {
  const [classes, setClasses] = useState<string[] | null>(null)
  const [access, setAccess] = useState<Access>(noAccess)
  const [mode, setMode] = useState<Mode>('off')
  const [reviewed, setReviewed] = useState(false)
  const [row, setRow] = useState<Row>(blank(''))
  const [schoolRoster, setSchoolRoster] = useState(false)
  const [canSyncRoster, setCanSyncRoster] = useState(false)
  const [students, setStudents] = useState<string[]>([])
  const [saved, setSaved] = useState<Row[]>([])
  const [conflict, setConflict] = useState<Row>()
  const [choices, setChoices] = useState<Choices>()
  const [checked, setChecked] = useState<Record<string, string[]>>({})
  const [paste, setPaste] = useState('')
  const [pending, setPending] = useState<PendingRow[]>([])
  const [loadedClass, setLoadedClass] = useState('')
  const [reload, setReload] = useState(0)
  const [dirty, setDirty] = useState(false)
  const retry = useRef<{ payload: string; id: string }>()
  const classWritable = access.write.includes(row.classroom)
  const historical = schoolRoster && !!row.revision && loadedClass === row.classroom && !students.includes(row.code)
  const canWrite = classWritable && !historical
  const canExport = access.export.includes(row.classroom) && !historical
  const documentAccess = { classroom: row.classroom, code: row.code, subject: row.subject }
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const [pages, setPages] = useState(1)
  const print = useRef<HTMLElement>(null)

  function loadSession(data: Session) {
    setClasses(data.classes)
    setMode(data.ai_mode)
    setAccess(data.access)
    setSchoolRoster(data.school_roster)
    setCanSyncRoster(data.can_sync_roster)
    setRow(blank(data.classes[0] || ''))
  }

  useEffect(() => {
    fetch('/api/v1/auth/me', { cache: 'no-store' }).then(async response => {
      if (response.status === 401) {
        window.location.replace('/login')
        return
      }
      if (!response.ok) throw new Error()
      loadSession(await response.json())
    }).catch(() => setError('계정 정보를 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.'))
  }, [])
  useEffect(() => {
    let active = true
    setLoadedClass('')
    if (row.classroom) request<{ students: string[]; evaluations: Row[] }>('class-workspace?classroom=' + encodeURIComponent(row.classroom))
      .then(rows => { if (active) { setSaved(rows.evaluations); setStudents(rows.students); setLoadedClass(row.classroom) } })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [row.classroom, reload])
  useEffect(() => {
    if (!dirty && !paste) return
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty, paste])
  useLayoutEffect(() => {
    if (preview && print.current) setPages(Math.ceil(print.current.scrollHeight / (273 * 96 / 25.4)))
  }, [preview, row])

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try { await work() } catch (err) { setError(err instanceof Error ? err.message : '작업을 완료하지 못했습니다.') }
    finally { setBusy(false) }
  }

  function canLeave() {
    return (!dirty && !paste) || window.confirm('저장하지 않은 입력이 있습니다. 현재 입력을 닫을까요?')
  }

  function edit(next: Row) {
    if (!canLeave()) return
    openRow(next)
  }

  function openRow(next: Row) {
    setDirty(false)
    setReviewed(false)
    setPaste('')
    setRow(next)
    setConflict(undefined)
    setChoices(undefined)
    setChecked({})
    setPending([])
    setPreview(false)
  }

  function update(key: string, value: string) {
    setDirty(true)
    setRow(old => ({ ...old, [key]: value }))
    if (!results.some(([result]) => result === key)) {
      setChoices(undefined)
      setReviewed(false)
      setChecked({})
    }
  }

  function parsePaste() {
    setError('')
    setPending([])
    try {
      setPending(reviewPastedPlans(paste, names, importKeys, schoolRoster ? students : undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : '붙여넣은 내용을 확인하세요.')
    }
  }

  async function save(items: Row[], fromPaste = false) {
    const payload = JSON.stringify(items)
    if (retry.current?.payload !== payload) retry.current = { payload, id: crypto.randomUUID() }
    let response: { saved: number; items: Row[] }
    try {
      response = await request('evaluations', items, retry.current.id)
    } catch (err) {
      if (!fromPaste && err instanceof ApiError && err.status === 409) {
        const latest = await request<Row[]>('evaluations?classroom=' + encodeURIComponent(row.classroom))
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
      setDirty(false)
    }
    setSaved(previous => {
      const batch = new Map(previous.map(item => [JSON.stringify([item.code, item.subject]), item]))
      response.items.forEach(item => batch.set(JSON.stringify([item.code, item.subject]), item))
      return [...batch.values()]
    })
    setNotice(response.saved + '행을 저장했습니다.')
  }

  function toggle(key: Result, sentence: string, selected: boolean) {
    setDirty(true)
    const entries = checked[key] || []
    const next = selected ? [...entries, sentence] : entries.filter(value => value !== sentence)
    setChecked(old => ({ ...old, [key]: next }))
    setRow(old => {
      const lines = old[key].split('\n')
      return { ...old, [key]: selected ? [...new Set([...lines.filter(Boolean), sentence])].join('\n') : lines.filter(line => line !== sentence).join('\n') }
    })
  }

  return <>
    <header className="screen">경은학교 개별화교육계획 운영 앱</header>
    <main>
      <div className="screen">
        <h1>2026 평가 도우미</h1>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {classes === null ? <p>로그인 상태 확인 중</p> : classes.length === 0 ? <section>
          <p>로그인했습니다. 현재 이 계정에 배정된 IEP 학급이 없습니다. PBSTeam의 담당 학급을 확인해 주세요.</p>
          <button onClick={() => void run(async () => { await request('auth/logout', {}); window.location.replace('/login') })}>로그아웃</button>
        </section> : <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          <button onClick={() => {
            if (!canLeave()) return
            void run(async () => {
              await request('auth/logout', {})
              window.location.replace('/login')
              setPaste('')
              setPending([])
              setSaved([])
              setChoices(undefined)
              setChecked({})
              setDirty(false)
              setReviewed(false)
              setPreview(false)
              retry.current = undefined
            })
          }}>로그아웃</button>
          <section>
            <label>학급<select value={row.classroom} onChange={e => edit(blank(e.target.value))}>
              {classes.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <h2>학급 작성 현황</h2>
            <button onClick={() => setReload(value => value + 1)}>목록 새로고침</button>
            {canSyncRoster && <button onClick={() => void run(async () => {
              type Changes = { students: number; classes: number; added: number; moved: number; removed: number; confirmation: string }
              const counts = await request<Changes>('classes/students/sync-pbst', {})
              if ((counts.moved || counts.removed) && !window.confirm(`추가 ${counts.added}명 · 학급 이동 ${counts.moved}명 · 재학 명단 제외 ${counts.removed}명입니다. 반영할까요?`)) return
              if (counts.added || counts.moved || counts.removed) {
                await request('classes/students/sync-pbst?apply=true&confirmation=' + counts.confirmation, {})
              }
              setNotice(`재학생 ${counts.students}명 · ${counts.classes}학급을 동기화했습니다.`)
              setReload(value => value + 1)
            })}>PBST 재학생 명단 동기화</button>}
            {schoolRoster && loadedClass === row.classroom && <p>이 학급 재학생 {students.length}명 · 평가가 한 건도 없는 학생 {students.filter(code => !saved.some(item => item.code === code && (item.period_eval || item.semester_eval))).length}명</p>}
            <table><thead><tr><th>학생코드</th><th>과목·영역</th><th>11-2월</th><th>2학기</th></tr></thead>
              <tbody>{(loadedClass === row.classroom ? saved : []).map(item => <tr key={JSON.stringify([item.code, item.subject])}>
                <td><button onClick={() => edit(item)}>{item.code}</button></td><td>{item.subject}</td>
                <td>{item.period_eval ? '작성' : '빈 칸'}</td><td>{item.semester_eval ? '작성' : '빈 칸'}</td>
              </tr>)}
              {schoolRoster && loadedClass === row.classroom && students.filter(code => !saved.some(item => item.code === code)).map(code =>
                <tr key={code}><td>{classWritable ? <button onClick={() => edit({ ...blank(row.classroom), code })}>{code}</button> : code}</td>
                  <td>평가 미작성</td><td>빈 칸</td><td>빈 칸</td></tr>)}</tbody>
            </table>
            <button disabled={!classWritable} onClick={() => edit(blank(row.classroom))}>새 평가</button>
          </section>
          {classWritable && <section>
            <h2>여러 명 붙여넣기</h2>
            <p>복사할 열 순서 — {names.join(' · ')}. 학생 이름 열을 먼저 지워 주세요.</p>
            <label>탭으로 구분한 계획<textarea value={paste} onChange={event => { setPaste(event.target.value); setPending([]) }} /></label>
            <button disabled={loadedClass !== row.classroom} onClick={parsePaste}>저장 전 확인</button>
            {pending.length > 0 && <>
              <ul>{pending.map((item, index) => <li key={index}>{item.code} · {item.subject} · {saved.some(old => old.code === item.code && old.subject === item.subject) ? '기존 계획 수정' : '신규'}</li>)}</ul>
              <button disabled={loadedClass !== row.classroom} onClick={() => void run(() => save(pending.map(item => {
                const existing = saved.find(candidate => candidate.code === item.code && candidate.subject === item.subject)
                return { ...(existing ?? blank(row.classroom)), ...item.values, code: item.code, subject: item.subject }
              }), true))}>계획 {pending.length}행 저장</button>
            </>}
          </section>}
          <section>
            <h2>2학기 계획과 11-2월 계획</h2>
            {row.code && <p>{row.classroom} · {row.code} · {row.subject || '과목 입력 전'} · {historical ? '이전 재학 기록 · 조회만 가능' : dirty ? '저장 전' : row.revision ? '저장됨' : '새 평가'}</p>}
            <div className="grid">
              <label>학생코드{schoolRoster ? <select value={row.code} disabled={!canWrite || !!row.revision || loadedClass !== row.classroom}
                onChange={event => row.code ? edit({ ...blank(row.classroom), code: event.target.value }) : update('code', event.target.value)}>
                <option value="">학생 선택</option>
                {row.code && !students.includes(row.code) && <option>{row.code}</option>}
                {(loadedClass === row.classroom ? students : []).map(code => <option key={code}>{code}</option>)}
              </select> : <input inputMode="numeric" maxLength={4} readOnly={!canWrite || !!row.revision} value={row.code} onChange={event => update('code', event.target.value)} />}</label>
              <label>과목 또는 영역<input maxLength={60} readOnly={!canWrite || !!row.revision} value={row.subject} onChange={event => update('subject', event.target.value)} /></label>
              {plan.map(([key, label]) => <label key={key}>{label}<textarea readOnly={!canWrite} value={row[key]} onChange={event => update(key, event.target.value)} /></label>)}
            </div>
          </section>
          <section>
            <h2>11-2월 관찰 근거</h2>
            <ObservationGuide />
            <label>관찰 기록
              <textarea readOnly={!canWrite} maxLength={4000} value={row.observation} onChange={event => update('observation', event.target.value)} />
            </label>
            <p>한 줄에 관찰 한 건을 적으세요. 활동 상황, 실제 반응, 의사소통 방식, 촉구와 확인한 횟수를 기록합니다.</p>
            <p>{modeLabels[mode]}</p>
            {mode === 'gemini' && <details><summary>외부로 보낼 내용 확인</summary>
              {[['goal','11-2월 목표'], ['semester_goal','2학기 목표'], ['criteria','평가 계획'], ['observation','11-2월 관찰'], ['previous','8-10월 평가']].map(([key,label]) =>
                <div key={key}><strong>{label}</strong><p style={{ whiteSpace: 'pre-wrap' }}>{row[key]?.replace(/(?<!\d)\d{4,}(?!\d)/g, '[번호 삭제]')}</p></div>)}
              <p>식별 가능한 표현이 있으면 해당 입력 칸을 수정하세요.</p>
            </details>}
            {mode === 'gemini' && <label>
              <input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
              Gemini로 보내는 목표·평가 계획·관찰·8-10월 평가에서 이름과 식별정보를 제거했습니다.
            </label>}
            <button className="primary" disabled={!canWrite || mode === 'off' || (mode === 'gemini' && !reviewed)}
              onClick={() => void run(async () => {
                setChoices(await request('evaluations/draft?reviewed=' + reviewed, row))
              })}>AI로 평가 초안 고르기</button>
            <p>초안에 쓸 관찰을 고르고 문장을 다듬으세요.</p>
          </section>
          {results.map(([key, label]) => <section key={key}>
            <h2>{label}</h2>
            <details><summary>예시 문장 고르기</summary>
              {['○○ 상황에서 ○○을 독립적으로 수행함.', '○○ 촉구 후 ○회 중 ○회 수행함.', '○○ 단계에서 지원이 필요해 다음 기간에 이어 지도함.'].map(sentence =>
                <label key={sentence}><input type="checkbox" disabled={!canWrite} checked={(checked[key] || []).includes(sentence)} onChange={event => toggle(key, sentence, event.target.checked)} /> {sentence}</label>)}
            </details>
            {choices?.messages[key] && <p>{choices.messages[key]}</p>}
            {!!choices?.choices[key].length && <details open>
              <summary>관찰 근거로 만든 초안</summary>
              {choices.choices[key].map(sentence => <label key={sentence}>
                <input type="checkbox" disabled={!canWrite} checked={(checked[key] || []).includes(sentence)}
                  onChange={event => toggle(key, sentence, event.target.checked)} /> {sentence}
              </label>)}
            </details>}
            <label>평가 문장<textarea readOnly={!canWrite} value={row[key]} onChange={event => update(key, event.target.value)} /></label>
            <button disabled={!canExport || !row[key] || !row.code || !row.subject} onClick={() => void run(async () => {
              await request('evaluations/print-audit?format=copy', documentAccess)
              await navigator.clipboard.writeText(row[key])
              setNotice(label + '을 복사했습니다.')
             })}>나이스용 복사</button>
            <small>{Array.from(row[key]).length}자 · 나이스 제한 확인 필요</small>
          </section>)}
          {conflict && <section><h2>같은 평가의 최신 저장본이 있습니다</h2>
            <p>각 칸에서 내 입력을 유지하거나 최신 문장을 가져온 뒤 다시 저장하세요.</p>
            {[...plan, ['observation', '관찰 기록'], ...results].filter(([key]) => row[key] !== conflict[key]).map(([key, label]) =>
              <div key={key}><strong>{label}</strong><p>내 입력 · {row[key] || '빈 칸'}</p><p>최신 저장본 · {conflict[key] || '빈 칸'}</p>
                <button onClick={() => update(key, conflict[key])}>이 칸에 최신 내용 적용</button></div>)}
            <button onClick={() => { setRow(old => ({ ...old, revision: conflict.revision })); setConflict(undefined); setDirty(true); setError('') }}>비교 완료 · 현재 입력 유지</button>
          </section>}
          <button className="primary" disabled={!canWrite || !!conflict || loadedClass !== row.classroom} onClick={() => void run(() => save([row]))}>평가 저장</button>
          {schoolRoster && canWrite && <button disabled={!row.code || !row.subject || !!paste || !!conflict || loadedClass !== row.classroom}
            onClick={() => void run(async () => {
              await save([row])
              const next = students.find(code => code !== row.code && !saved.some(item => item.code === code && (item.period_eval || item.semester_eval)))
              if (next) {
                const existing = saved.find(item => item.code === next && item.subject === row.subject)
                openRow(existing || { ...blank(row.classroom), code: next, subject: row.subject })
                setNotice('저장했습니다. 다음 미작성 학생의 평가를 열었습니다.')
              }
            })}>저장 후 다음 미작성 학생</button>}
          <button disabled={!canExport || !row.code || !row.subject} onClick={() => setPreview(value => !value)}>{preview ? '미리보기 닫기' : 'A4 미리보기'}</button>
          {preview && <>
            <span>예상 {pages}쪽</span>
            <button onClick={() => void run(async () => { await request('evaluations/print-audit', documentAccess); window.print() })}>인쇄</button>
            <button onClick={() => void run(async () => {
              const document = print.current
              if (!document) return
              await request('evaluations/print-audit?format=hwpx', documentAccess)
              await downloadHwpxFromDom(document, '2026학년도 2학기 평가')
              setNotice('HWPX 파일을 저장했습니다.')
            })}>HWPX 저장</button>
          </>}
        </fieldset>}
      </div>
      {preview && <section ref={print} className="print-sheet">
        <h1>2026학년도 2학기 평가</h1>
        <p>{row.classroom} · {row.code} · {row.subject}</p>
        {results.map(([key, label]) => <div key={key}><h2>{label}</h2><p>{row[key]}</p></div>)}
      </section>}
    </main>
  </>
}
