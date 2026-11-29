'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import IepEvalHelperWorkspace from './IepEvalHelperWorkspace'

export default function Eval2026Page() {
  const { user, classroom, setClassroom, scopeLabel } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="eval-2026"
        title="11-2월/2학기 IEP 평가 도우미"
        subtitle={`과목 · 평가 역량 · 학생 12영역 기능 특성을 바탕으로 관찰 근거와 11-2월/2학기 IEP 평가를 작성합니다 · 담당 범위: ${scopeLabel()}`}
      >
        <ClassGate>
          {user && (
            <IepEvalHelperWorkspace
              classes={user.classes}
              classroom={classroom}
              onClassroomChange={setClassroom}
            />
          )}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
