'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import Eval2026Doc from '../components/Eval2026Doc'

export default function Eval2026Page() {
  const { user, classroom, setClassroom, scopeLabel } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="eval-2026"
        title="2026 평가 도우미"
        subtitle={`11-2월 평가 · 2학기 평가를 관찰 근거로 작성합니다 · 담당 범위: ${scopeLabel()}`}
      >
        <ClassGate>
          {user && <Eval2026Doc session={user} classroom={classroom} onClassroomChange={setClassroom} />}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
