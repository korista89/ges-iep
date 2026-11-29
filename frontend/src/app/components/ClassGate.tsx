'use client'

import React, { type ReactNode } from 'react'
import Link from 'next/link'
import { useAuth } from './AuthProvider'
import { SIBLING_APPS } from '../constants'

/** 배정된 학급이 없으면 문서 화면 대신 안내를 보여 준다(저장·조회 권한 없음). */
export default function ClassGate({ children }: { children: ReactNode }) {
  const { user, isAdmin, isDivisionHead } = useAuth()
  if (!user) return null
  if (user.classes.length > 0) return <>{children}</>

  const canSeeAll = isAdmin() || isDivisionHead()
  return (
    <div className="card" role="status" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
      <div style={{ fontWeight: 800, fontSize: '1.02rem', marginBottom: 6 }}>
        {canSeeAll ? '조회할 학급이 아직 없습니다' : '배정된 학급이 아직 없습니다'}
      </div>
      <div style={{ fontSize: '0.9rem', lineHeight: 1.7 }}>
        {canSeeAll
          ? '과정부장·관리자 계정에 담당 과정이나 학급이 지정되지 않았습니다. 경은PBST에서 배정을 확인해 주세요.'
          : '현재 계정은 경은PBST 계정 원장(Users)에 담당 학급이 지정되지 않았습니다. 학급 배정은 '}
        <a
          href={SIBLING_APPS.pbst.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: 'underline', fontWeight: 700 }}
        >
          경은PBST(gespbs.com)
        </a>
        에서 관리자에게 요청해 주세요.
      </div>
      <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Link href="/flowchart" className="btn btn-secondary">
          🗺️ IEP운영흐름도 보기
        </Link>
        <Link href="/" className="btn btn-secondary">
          운영 홈으로
        </Link>
      </div>
    </div>
  )
}
