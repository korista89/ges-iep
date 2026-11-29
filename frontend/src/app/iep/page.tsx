'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import IepDoc from '../components/IepDoc'

export default function IepPage() {
  const { user, classroom, setClassroom, scopeLabel } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="iep"
        title="① IEP 작성 (5영역 · 12단계)"
        subtitle={`의사소통·자립생활·신체활동·여가활동·생활적응을 12단계 순서로 작성합니다 · 담당 범위: ${scopeLabel()}`}
      >
        <ClassGate>
          {user && <IepDoc session={user} classroom={classroom} onClassroomChange={setClassroom} />}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
