'use client'

import React from 'react'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import ClassGate from '../components/ClassGate'
import IepEvalHelperWorkspace from './IepEvalHelperWorkspace'

export default function Eval2026Page() {
  const { user, classroom, setClassroom, isAdmin } = useAuth()
  return (
    <AuthCheck>
      <AppShell
        currentPage="eval-2026"
        title="11-2월/2학기 IEP 평가 도우미"
      >
        <p style={{ color: "#475569", fontSize: "0.875rem", lineHeight: 1.6 }}>이 도우미는 경은학교 선생님들의 학기말 업무를 돕기 위해 만들었습니다. 학생 개인정보는 비식별 처리되어 있으며, 저장된 원자료는 학기 종료 후 일괄 삭제할 예정입니다.</p>
        <ClassGate>
          {user && (
            <IepEvalHelperWorkspace
              classes={user.classes}
              classroom={classroom}
              onClassroomChange={setClassroom}
              isAdmin={isAdmin()}
            />
          )}
        </ClassGate>
      </AppShell>
    </AuthCheck>
  )
}
