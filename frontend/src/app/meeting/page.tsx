'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import MeetingDoc from '../components/MeetingDoc'

export default function MeetingPage() {
  const { user, classroom, setClassroom, scopeLabel } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="meeting"
        title="③ 개별화교육지원팀 협의록"
        subtitle={`학기 초 수립·학기 말 평가 협의를 역할 표기로 기록합니다 · 담당 범위: ${scopeLabel()}`}
      >
        <ClassGate>
          {user && <MeetingDoc session={user} classroom={classroom} onClassroomChange={setClassroom} />}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
