'use client'

import { FormEvent, useEffect, useState } from 'react'

const tabs = [['teacher', '담임·교과'], ['staff', '과정부장'], ['admin', '관리자']] as const
type Tab = typeof tabs[number][0]
type Account = { id: string; tab: Tab }

export default function LoginPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [tab, setTab] = useState<Tab>('teacher')
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const options = accounts.filter(account => account.tab === tab)
  const selected = id || options[0]?.id || ''

  useEffect(() => {
    fetch('/api/v1/auth/me', { cache: 'no-store' })
      .then(response => { if (response.ok) window.location.replace('/') }).catch(() => {})
    fetch('/api/v1/auth/accounts', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error()
      setAccounts(await response.json())
    }).catch(() => setError('계정 목록을 불러오지 못했습니다. PBSTeam 아이디를 직접 입력하세요.'))
      .finally(() => setLoading(false))
  }, [])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: selected, password }),
      })
      if (!response.ok) throw new Error((await response.json()).detail || '로그인에 실패했습니다.')
      window.location.replace('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했습니다.')
      setBusy(false)
    }
  }

  return <main className="login-screen"><section className="login-card">
    <h1>경은 개별화교육계획</h1>
    <p>PBSTeam 계정으로 로그인하세요.</p>
    <div className="login-tabs">{tabs.map(([key, label]) =>
      <button type="button" key={key} aria-pressed={tab === key} disabled={busy}
        onClick={() => { setTab(key); setId(''); setPassword(''); setError('') }}>{label}</button>)}</div>
    <form onSubmit={login}>
      <label>계정 선택
        {options.length ? <select name="user_id" value={selected} disabled={busy} onChange={e => setId(e.target.value)}>
          {options.map(account => <option key={account.id}>{account.id}</option>)}
        </select> : <input name="user_id" autoComplete="username" disabled={loading || busy}
          value={id} onChange={e => setId(e.target.value)} required />}
      </label>
      <label>비밀번호<input name="password" autoComplete="current-password" type="password" value={password}
        onChange={e => setPassword(e.target.value)} required /></label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={loading || busy || !selected}>{busy ? '로그인 중…' : '로그인'}</button>
    </form>
    <a href="https://gespbs.com">PBSTeam에서 비밀번호 변경·계정 관리</a>
  </section></main>
}
