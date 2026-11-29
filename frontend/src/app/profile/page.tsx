'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import StudentProfileDoc from '../components/StudentProfileDoc'

export default function ProfilePage() {
  const { user, classroom, setClassroom, scopeLabel } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="profile"
        title="⓪ 학생 특성 요약 (기초조사)"
        subtitle={`4자리 학생코드로 학습·의사소통·생활·건강 특성을 정리합니다 · 담당 범위: ${scopeLabel()}`}
      >
        <ClassGate>
          {user && <StudentProfileDoc session={user} classroom={classroom} onClassroomChange={setClassroom} />}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
