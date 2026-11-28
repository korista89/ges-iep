'use client'

import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { downloadHwpxFromDom } from './lib/hwpx'
import { parseTsv } from './lib/tsv'

const plan = [
  ['competency', '학기 핵심 지도 역량'], ['current', '학기 현행수준'], ['semester_goal', '2학기 목표'],
  ['goal', '11-2월 목표'], ['content', '내용'], ['method', '방법'], ['criteria', '평가 계획'], ['previous', '8-10월 평가'],
] as const
const results = [['period_eval', '11-2월 평가'], ['semester_eval', '2학기 평가']] as const
type Result = typeof results[number][0]
type Row = Record<string, string> & { classroom: string; code: string; subject: string }
type Choices = Record<Result, string[][]>
const levels = ['목표 달성(독립)', '대체로 달성(일부 촉구)', '부분 달성(촉구 필요)', '미달성·다음 학기 이어 지도']
const names = ['학생코드', '과목 또는 영역', ...plan.map(([, label]) => label)]
const importKeys = ['code', 'subject', ...plan.map(([key]) => key)]
const blank = (classroom: string): Row => ({ classroom, code: '', subject: '', ...Object.fromEntries([...plan, ...results].map(([key]) => [key, ''])) })

async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/v1/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '입력값과 개인정보 포함 여부를 확인하세요.')
  return data
}

export default function Home() {
  const [classes, setClasses] = useState<string[] | null>(null)
  const [row, setRow] = useState<Row>(blank(''))
  const [saved, setSaved] = useState<Row[]>([])
  const [choices, setChoices] = useState<Choices>()
  const [checked, setChecked] = useState<Record<string, string[]>>({})
  const [paste, setPaste] = useState('')
  const [pending, setPending] = useState<Row[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const [pages, setPages] = useState(1)
  const print = useRef<HTMLElement>(null)

  function loadSession(data: { classes: string[] }) {
    setClasses(data.classes)
    setRow(blank(data.classes[0] || ''))
  }

  useEffect(() => {
    request<{ classes: string[] }>('auth/me').then(loadSession).catch(() => setClasses([]))
  }, [])
  useEffect(() => {
    let active = true
    setSaved([])
    if (row.classroom) request<Row[]>('evaluations?classroom=' + encodeURIComponent(row.classroom))
      .then(rows => { if (active) setSaved(rows) })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [row.classroom])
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

  function edit(next: Row) {
    setRow(next)
    setChoices(undefined)
    setChecked({})
    setPending([])
    setPreview(false)
  }

  function update(key: string, value: string) {
    setRow(old => ({ ...old, [key]: value }))
    if (!results.some(([result]) => result === key)) {
      setChoices(undefined)
      setChecked({})
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void run(async () => loadSession(await request('auth/login', Object.fromEntries(data))))
  }

  function parsePaste() {
    setError('')
    setPending([])
    const cells = parseTsv(paste)
    if (!cells) {
      setError('큰따옴표로 묶인 셀을 확인한 뒤 시트에서 다시 복사하세요.')
      return
    }
    if (!cells.length) return
    let indices = importKeys.map((_, i) => i)
    if (cells[0].includes('학생코드')) {
      const header = cells.shift()!
      indices = names.map(label => header.indexOf(label))
      if (indices[1] < 0) indices[1] = header.findIndex(name => ['과목', '영역'].includes(name))
    }
    if (indices[0] < 0 || indices[1] < 0 || !cells.length || cells.length > 100 || cells.some(parts =>
      !/^[0-9]{4}$/.test(parts[indices[0]] ?? '') || !parts[indices[1]] || parts.some((value, i) =>
        value && (!indices.includes(i) || /(?:이름|성명)[:：]|[가-힣]{2,4}\s*(?:학생|교사|보호자)(?:은|는|이|가|의)/.test(value))))) {
      setError('1~100행의 학생코드와 과목을 확인하세요. 이름 열이나 추가 열은 지운 뒤 다시 붙여넣으세요.')
      return
    }
    setPending(cells.map(parts => ({ ...blank(row.classroom), ...Object.fromEntries(importKeys.map((key, i) => [key, parts[indices[i]] || ''])) })))
  }

  async function save(items: Row[]) {
    await request('evaluations', items)
    setSaved(await request('evaluations?classroom=' + encodeURIComponent(row.classroom)))
    setPending([])
    setPaste('')
    setNotice(items.length + '행을 저장했습니다.')
  }

  function toggle(key: Result, sentence: string, selected: boolean) {
    const entries = checked[key] || []
    const next = selected ? [...entries, sentence] : entries.filter(value => value !== sentence)
    setChecked(old => ({ ...old, [key]: next }))
    setRow(old => {
      const lines = old[key].split('\n')
      return { ...old, [key]: selected ? [...lines.filter(Boolean), sentence].join('\n') : lines.filter(line => line !== sentence).join('\n') }
    })
  }

  return <>
    <header className="screen">경은학교 개별화교육계획 운영 앱</header>
    <main>
      <div className="screen">
        <h1>2026 평가 도우미</h1>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {classes === null ? <p>로그인 상태 확인 중</p> : classes.length === 0 ? <form onSubmit={login}>
          <label>아이디<input name="user_id" autoComplete="username" required /></label>
          <label>비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="primary" disabled={busy}>로그인</button>
          <a href="https://gespbs.com">PBSTeam 계정 관리</a>
        </form> : <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          <button onClick={() => void run(async () => { await request('auth/logout', {}); setClasses([]); edit(blank('')) })}>로그아웃</button>
          <section>
            <label>학급<select value={row.classroom} onChange={e => edit(blank(e.target.value))}>
              {classes.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <h2>학급 작성 현황</h2>
            <table><thead><tr><th>학생코드</th><th>과목·영역</th><th>11-2월</th><th>2학기</th></tr></thead>
              <tbody>{saved.map(item => <tr key={JSON.stringify([item.code, item.subject])}>
                <td><button onClick={() => edit(item)}>{item.code}</button></td><td>{item.subject}</td>
                <td>{item.period_eval ? '작성' : '빈 칸'}</td><td>{item.semester_eval ? '작성' : '빈 칸'}</td>
              </tr>)}</tbody>
            </table>
            <button onClick={() => edit(blank(row.classroom))}>새 평가</button>
          </section>
          <section>
            <h2>여러 명 붙여넣기</h2>
            <p>복사할 열 순서 — {names.join(' · ')}. 학생 이름 열을 먼저 지워 주세요.</p>
            <label>탭으로 구분한 계획<textarea value={paste} onChange={event => { setPaste(event.target.value); setPending([]) }} /></label>
            <button onClick={parsePaste}>저장 전 확인</button>
            {pending.length > 0 && <>
              <ul>{pending.map((item, index) => <li key={index}>{item.code} · {item.subject}</li>)}</ul>
              <button onClick={() => void run(() => save(pending.map(item => {
                const existing = saved.find(candidate => candidate.code === item.code && candidate.subject === item.subject)
                return existing ? { ...item, period_eval: existing.period_eval, semester_eval: existing.semester_eval } : item
              })))}>계획 {pending.length}행 저장</button>
            </>}
          </section>
          <section>
            <h2>2학기 계획과 11-2월 계획</h2>
            <div className="grid">
              <label>학생코드<input inputMode="numeric" maxLength={4} value={row.code} onChange={event => update('code', event.target.value)} /></label>
              <label>과목 또는 영역<input maxLength={60} value={row.subject} onChange={event => update('subject', event.target.value)} /></label>
              {plan.map(([key, label]) => <label key={key}>{label}<textarea value={row[key]} onChange={event => update(key, event.target.value)} /></label>)}
            </div>
            <button className="primary" onClick={() => void run(async () => {
              setChoices(await request('evaluations/draft', row))
            })}>AI로 평가 문장 예시 만들기</button>
            <p>실제 수행에 맞는 예시를 고른 뒤 관찰 결과와 횟수를 고쳐 주세요.</p>
          </section>
          {results.map(([key, label]) => <section key={key}>
            <h2>{label}</h2>
            <details><summary>예시 문장 고르기</summary>
              {['○○ 상황에서 ○○을 독립적으로 수행함.', '○○ 촉구 후 ○회 중 ○회 수행함.', '○○ 단계에서 지원이 필요해 다음 기간에 이어 지도함.'].map(sentence =>
                <label key={sentence}><input type="checkbox" checked={(checked[key] || []).includes(sentence)} onChange={event => toggle(key, sentence, event.target.checked)} /> {sentence}</label>)}
            </details>
            {choices?.[key].map((group, index) => <details key={levels[index]} open={index === 0}>
              <summary>{levels[index]}</summary>
              {group.map(sentence => <label key={sentence}><input type="checkbox" checked={(checked[key] || []).includes(sentence)} onChange={event => toggle(key, sentence, event.target.checked)} /> {sentence}</label>)}
            </details>)}
            <label>평가 문장<textarea value={row[key]} onChange={event => update(key, event.target.value)} /></label>
            <button onClick={() => void run(async () => { await navigator.clipboard.writeText(row[key]); setNotice(label + '을 복사했습니다.') })}>나이스용 복사</button>
            <small>{Array.from(row[key]).length}자 · 나이스 제한 확인 필요</small>
          </section>)}
          <button className="primary" onClick={() => void run(() => save([row]))}>평가 저장</button>
          <button onClick={() => setPreview(value => !value)}>{preview ? '미리보기 닫기' : 'A4 미리보기'}</button>
          {preview && <>
            <span>예상 {pages}쪽</span>
            <button onClick={() => void run(async () => { await request('evaluations/print-audit', {}); window.print() })}>인쇄</button>
            <button onClick={() => void run(async () => {
              const document = print.current
              if (!document) return
              await request('evaluations/print-audit?format=hwpx', {})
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
