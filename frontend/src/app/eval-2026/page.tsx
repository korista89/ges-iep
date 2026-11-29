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
