'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { afterLogin } from '../lib/authNavigation'
import { useAuth, type IepUser } from '../components/AuthProvider'
import { CLASS_LIST } from '../constants'

const STAFF_ACCOUNTS = [
  { id: '초등저학년부장', name: '초등저학년부장 (유치원·초1·초2)' },
  { id: '초등고학년부장', name: '초등고학년부장 (초3~초6)' },
  { id: '중학교부장', name: '중학교부장' },
  { id: '고등학교부장', name: '고등학교부장' },
  { id: '전공과부장', name: '전공과부장' },
]

type Tab = 'teacher' | 'staff' | 'admin'
type Account = { id: string; tab: Tab }

export default function LoginPage() {
  const router = useRouter()
  const { user, login } = useAuth()

  const [loginType, setLoginType] = useState<Tab>('teacher')
  const [accounts, setAccounts] = useState<Account[]>([])
  const [selectedUserId, setSelectedUserId] = useState<string>(CLASS_LIST[0].loginId)
  const [staffId, setStaffId] = useState<string>(STAFF_ACCOUNTS[0].id)
  const [adminId, setAdminId] = useState<string>('admin')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (user) {
      router.replace(afterLogin())
    }
  }, [user, router])

  useEffect(() => {
    fetch('/api/v1/auth/accounts', { cache: 'no-store' })
      .then(async res => {
        if (!res.ok) throw new Error()
        const list: Account[] = await res.json()
        setAccounts(list)
        const teachers = list.filter(a => a.tab === 'teacher')
        if (teachers.length && !CLASS_LIST.some(c => c.loginId === teachers[0].id)) {
          setSelectedUserId(teachers[0].id)
        }
        const admins = list.filter(a => a.tab === 'admin')
        if (admins.length) setAdminId(admins[0].id)
      })
      .catch(() => {})
  }, [])

  const liveTeachers = accounts.filter(a => a.tab === 'teacher')
  const staticTeachers = CLASS_LIST.map(c => ({ id: c.loginId, name: `${c.name} (${c.loginId})` }))
  const teacherAccounts = liveTeachers.length
    ? [
        ...staticTeachers.filter(t => liveTeachers.some(a => a.id === t.id)),
        ...liveTeachers
          .filter(a => !staticTeachers.some(t => t.id === a.id))
          .map(a => ({ id: a.id, name: a.id })),
      ]
    : staticTeachers

  const liveStaff = accounts.filter(a => a.tab === 'staff')
  const staffAccounts = liveStaff.length
    ? liveStaff.map(a => ({ id: a.id, name: STAFF_ACCOUNTS.find(s => s.id === a.id)?.name || a.id }))
    : STAFF_ACCOUNTS
  const adminAccounts = accounts.filter(a => a.tab === 'admin')

  const currentTeacherId = teacherAccounts.some(t => t.id === selectedUserId)
    ? selectedUserId
    : teacherAccounts[0]?.id || selectedUserId
  const currentStaffId = staffAccounts.some(s => s.id === staffId) ? staffId : staffAccounts[0]?.id || staffId
  const currentAdminId = adminAccounts.some(a => a.id === adminId) ? adminId : adminAccounts[0]?.id || adminId

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const userId = loginType === 'teacher' ? currentTeacherId : loginType === 'staff' ? currentStaffId : currentAdminId
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, password }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.detail || '로그인에 실패했습니다.')
      login(data as IepUser)
      router.replace(afterLogin())
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했습니다.')
      setBusy(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #1e3a8a 0%, #312e81 100%)',
        padding: 20,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 20,
          boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
          width: '100%',
          maxWidth: 460,
          padding: '40px 36px',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/school-logo.png" alt="경은학교 로고" style={{ height: 52, width: 52, borderRadius: '50%' }} />
            <h1 style={{ fontSize: '1.55rem', fontWeight: 900, color: '#1e3a8a' }}>경은 IEP</h1>
          </div>
          <p style={{ color: '#475569', fontSize: '0.92rem' }}>경은학교 개별화교육계획(IEP) 운영 앱</p>
        </div>

        <SsoRecovery />
        {error && (
          <div
            role="alert"
            style={{
              padding: '11px 14px',
              marginBottom: 18,
              background: '#fef2f2',
              color: '#b91c1c',
              border: '1px solid #fecaca',
              borderRadius: 10,
              fontSize: '0.9rem',
            }}
          >
            ⚠️ {error}
          </div>
        )}

        <div className="login-tabs" style={{ display: 'flex', marginBottom: 20, background: '#f1f5f9', padding: 4, borderRadius: 10 }}>
          {(
            [
              ['teacher', '담임·교과'],
              ['staff', '과정부장'],
              ['admin', '관리자'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={loginType === k}
              disabled={busy}
              onClick={() => {
                setLoginType(k)
                setError('')
              }}
              style={{
                flex: 1,
                padding: '10px 6px',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: '0.9rem',
                background: loginType === k ? '#fff' : 'transparent',
                color: loginType === k ? '#1e3a8a' : '#64748b',
                boxShadow: loginType === k ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleLogin} style={{ display: 'grid', gap: 16 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 6, fontWeight: 700, color: '#334155', fontSize: '0.9rem' }}>계정 선택</label>
            {loginType === 'teacher' ? (
              <select
                name="user_id"
                className="form-select"
                style={{ width: '100%', padding: 12 }}
                value={currentTeacherId}
                disabled={busy}
                onChange={e => setSelectedUserId(e.target.value)}
              >
                {teacherAccounts.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : loginType === 'staff' ? (
              <select
                name="user_id"
                className="form-select"
                style={{ width: '100%', padding: 12 }}
                value={currentStaffId}
                disabled={busy}
                onChange={e => setStaffId(e.target.value)}
              >
                {staffAccounts.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : adminAccounts.length > 0 ? (
              <select
                name="user_id"
                className="form-select"
                style={{ width: '100%', padding: 12 }}
                value={currentAdminId}
                disabled={busy}
                onChange={e => setAdminId(e.target.value)}
              >
                {adminAccounts.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.id}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name="user_id"
                className="form-input"
                style={{ width: '100%', padding: 12 }}
                value={currentAdminId}
                disabled={busy}
                onChange={e => setAdminId(e.target.value)}
              />
            )}
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 6, fontWeight: 700, color: '#334155', fontSize: '0.9rem' }}>비밀번호</label>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              className="form-input"
              style={{ width: '100%', padding: 12 }}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="경은PBST · 경은 교과·평가와 같은 비밀번호"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary primary" disabled={busy} style={{ padding: '14px', fontSize: '1rem', marginTop: 4 }}>
            {busy ? '로그인 중…' : '로그인'}
          </button>
        </form>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #e2e8f0', fontSize: '0.82rem', color: '#475569', lineHeight: 1.65 }}>
          <div>
            • 계정은 형제 사이트 <strong>경은PBST (gespbs.com)</strong> · <strong>경은 교과·평가</strong>와 같은 아이디·비밀번호를 사용합니다.
          </div>
          <div>
            • 비밀번호 변경·계정 관리는{' '}
            <a href="https://gespbs.com" target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'underline', fontWeight: 700 }}>
              gespbs.com
            </a>
            에서 진행해 주세요.
          </div>
          <div>• 이 앱은 학생 실명을 저장하지 않고 4자리 학생코드만 사용합니다.</div>
        </div>
      </div>
    </div>
  )
}


function SsoRecovery() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(new URLSearchParams(window.location.search).get('sso') === 'retry')
  }, [])
  if (!visible) return null
  return (
    <p role="status">
      PBST 자동 로그인 연결이 끝났습니다. 아래에서 직접 로그인하거나
      {' '}<a href="https://gespbs.com">PBST 메뉴에서 다시 열기</a>를 이용하세요.
    </p>
  )
}
