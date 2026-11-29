'use client'

import { useEffect, useState } from 'react'
import Eval2026Doc, { type Eval2026Session } from './components/Eval2026Doc'
import IepDoc from './components/IepDoc'
import MeetingDoc from './components/MeetingDoc'
import MonitoringDoc from './components/MonitoringDoc'
import StudentProfileDoc from './components/StudentProfileDoc'
import { apiRequest } from './lib/api'

type DocTab = 'eval2026' | 'profile' | 'iep' | 'monitoring' | 'meeting'

const DOC_TABS: readonly { id: DocTab; label: string }[] = [
  { id: 'eval2026', label: '2026 평가 도우미' },
  { id: 'profile', label: '학생 특성 요약' },
  { id: 'iep', label: 'IEP 작성 (5영역·12단계)' },
  { id: 'monitoring', label: '모니터링 시행기록' },
  { id: 'meeting', label: '개별화교육지원팀 협의록' },
]

export default function Home() {
  const [session, setSession] = useState<Eval2026Session | null>(null)
  const [classroom, setClassroom] = useState('')
  const [tab, setTab] = useState<DocTab>('eval2026')
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/v1/auth/me', { cache: 'no-store' })
      .then(async response => {
        if (response.status === 401) {
          window.location.replace('/login')
          return
        }
        if (!response.ok) throw new Error()
        const data: Eval2026Session = await response.json()
        setSession(data)
        setClassroom(data.classes[0] || '')
      })
      .catch(() => setError('계정 정보를 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.'))
  }, [])

  async function logout() {
    await apiRequest('auth/logout', {}).catch(() => {})
    window.location.replace('/login')
  }

  return (
    <>
      <header className="screen no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <strong>경은학교 개별화교육계획(IEP) 운영 앱</strong>
        {session && (
          <button type="button" onClick={() => void logout()} style={{ margin: 0, padding: '4px 10px', fontSize: '0.86rem' }}>
            로그아웃
          </button>
        )}
      </header>
      <main>
        {error && (
          <div className="no-print">
            <p role="alert">{error}</p>
          </div>
        )}
        {!session ? (
          <p className="no-print">로그인 상태 확인 중…</p>
        ) : session.classes.length === 0 ? (
          <section className="no-print">
            <p>로그인했습니다. 현재 이 계정에 배정된 IEP 학급이 없습니다. PBSTeam의 담당 학급을 확인해 주세요.</p>
            <button type="button" onClick={() => void logout()}>
              로그아웃
            </button>
          </section>
        ) : (
          <>
            <nav className="doc-nav no-print" aria-label="문서 선택">
              {DOC_TABS.map(item => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
            {tab === 'eval2026' && <Eval2026Doc session={session} classroom={classroom} onClassroomChange={setClassroom} />}
            {tab === 'profile' && <StudentProfileDoc session={session} classroom={classroom} onClassroomChange={setClassroom} />}
            {tab === 'iep' && <IepDoc session={session} classroom={classroom} onClassroomChange={setClassroom} />}
            {tab === 'monitoring' && <MonitoringDoc session={session} classroom={classroom} onClassroomChange={setClassroom} />}
            {tab === 'meeting' && <MeetingDoc session={session} classroom={classroom} onClassroomChange={setClassroom} />}
          </>
        )}
      </main>
    </>
  )
}
