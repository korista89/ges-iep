'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import MonitoringDoc from '../components/MonitoringDoc'

export default function MonitoringPage() {
  const { user, classroom, setClassroom, scopeLabel } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="monitoring"
        title="② 모니터링 시행기록"
        subtitle={`기간 목표별 시도·촉진 수준·의사소통 방식을 기록하면 달성률이 자동 계산됩니다 · 담당 범위: ${scopeLabel()}`}
      >
        <ClassGate>
          {user && <MonitoringDoc session={user} classroom={classroom} onClassroomChange={setClassroom} />}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
