'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { AuthCheck, useAuth } from './components/AuthProvider'
import AppShell from './components/AppShell'
import { apiRequest } from './lib/api'
import { DEFAULT_SCHOOL_YEAR, SCHOOL_YEARS, SIBLING_APPS } from './constants'

interface ClassStat {
  classroom: string
  student_count: number
  eval2026_count: number
  eval2026_students: number
  profile_count: number
  iep_count: number
  iep_students: number
  trial_count: number
  meeting_count: number
}

interface Overview {
  year: string
  class_count: number
  student_count: number
  eval2026_count: number
  eval2026_students: number
  profile_count: number
  iep_count: number
  iep_students: number
  trial_count: number
  meeting_count: number
  by_class: ClassStat[]
}

export default function HomePage() {
  const { user, scopeLabel } = useAuth()
  const [year, setYear] = useState<string>(DEFAULT_SCHOOL_YEAR)
  const [ov, setOv] = useState<Overview | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    apiRequest<Overview>(`overview?year=${encodeURIComponent(year)}`)
      .then(data => {
        if (active) setOv(data)
      })
      .catch(() => {
        if (active) setOv(null)
      })
    return () => {
      active = false
    }
  }, [user, year])

  const steps = [
    {
      no: '⓪',
      title: '학생 특성 요약 (기초조사)',
      href: '/profile',
      desc: '이름·진단명 없이 4자리 학생코드로 학습·의사소통·생활·건강·효과적 지도 방법을 예시 문장으로 정리합니다.',
      stat: ov ? `작성 완료 ${ov.profile_count} / ${ov.student_count}명` : '4자리 학생코드 · 예시 문장 체크',
      color: '#0284c7',
    },
    {
      no: '①',
      title: 'IEP 작성 (5영역 · 12단계)',
      href: '/iep',
      desc: '나이스 일상생활 5개 영역(의사소통·자립생활·신체활동·여가활동·생활적응)을 한 해 12단계 순서대로 작성합니다.',
      stat: ov ? `저장된 영역 계획 ${ov.iep_count}건 (학생 ${ov.iep_students}명)` : '5영역 × 12단계 · 5영역 학기 인쇄',
      color: '#2563eb',
    },
    {
      no: '②',
      title: '모니터링 시행기록',
      href: '/monitoring',
      desc: '기간 목표별 T1~T5 O/X, 촉진 수준(1~5), 의사소통 방식을 기록하면 달성률과 성취 상태가 자동 계산됩니다.',
      stat: ov ? `저장된 시행기록 ${ov.trial_count}건` : '달성률·성취상태·추이 그래프 자동',
      color: '#0891b2',
    },
    {
      no: '③',
      title: '2026 평가 도우미 (즉시 사용)',
      href: '/eval-2026',
      desc: '2026학년도 2학기 11-2월 평가·2학기 평가를 관찰 근거로 다듬어 나이스 복사·A4 인쇄·HWPX 저장까지 끝냅니다.',
      stat: ov ? `2026 평가 ${ov.eval2026_count}건 (학생 ${ov.eval2026_students}명)` : '관찰 근거 기반 AI 초안 · TSV 붙여넣기',
      color: '#7c3aed',
    },
    {
      no: '④',
      title: '개별화교육지원팀 협의록',
      href: '/meeting',
      desc: '학기 초 수립·학기 말 평가 협의 경위와 결정 사항을 실명 대신 역할 표기로 작성해 인쇄·보관합니다.',
      stat: ov ? `저장된 협의록 ${ov.meeting_count}건` : '작성=인쇄 양식 · A4 1쪽 · HWPX',
      color: '#059669',
    },
  ]

  const noAssignedClass = user && user.classes.length === 0

  return (
    <AuthCheck>
      <AppShell
        currentPage="home"
        title="경은학교 개별화교육계획(IEP) 운영"
        subtitle={`담당 범위: ${scopeLabel()} · 학생 실명 미사용(4자리 학생코드)`}
        headerActions={
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select className="form-select" value={year} onChange={e => setYear(e.target.value)} aria-label="학년도">
              {SCHOOL_YEARS.map(y => (
                <option key={y} value={y}>
                  {y}학년도
                </option>
              ))}
            </select>
          </div>
        }
      >
        {noAssignedClass && (
          <div
            className="card"
            style={{
              marginBottom: 16,
              background: '#fffbeb',
              borderColor: '#fde68a',
              color: '#92400e',
            }}
          >
            <div style={{ fontWeight: 800, marginBottom: 4 }}>배정된 학급이 아직 없습니다</div>
            <div style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
              현재 계정은 경은PBST 계정 원장(Users)에 담당 학급이 지정되지 않았습니다. 학급 배정은{' '}
              <a href={SIBLING_APPS.pbst.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', fontWeight: 700 }}>
                경은PBST(gespbs.com)
              </a>
              에서 관리자에게 요청해 주세요. 아래 <strong>IEP운영흐름도</strong>에서 전체 작동 방식은 바로 확인하실 수 있습니다.
            </div>
          </div>
        )}

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">담당 학급 · 재학생</div>
            <div className="kpi-value">{ov ? `${ov.class_count}학급 · ${ov.student_count}명` : `${user?.classes.length ?? 0}학급`}</div>
            <div className="kpi-subtext">PBST 4자리 학생코드 기준</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">2026 평가 도우미</div>
            <div className="kpi-value">{ov ? `${ov.eval2026_count}건` : '-'}</div>
            <div className="kpi-subtext">평가 작성 학생 {ov?.eval2026_students ?? 0}명</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">학생 특성 · IEP 5영역</div>
            <div className="kpi-value">{ov ? `${ov.profile_count}명 / ${ov.iep_count}건` : '-'}</div>
            <div className="kpi-subtext">{year}학년도 기준 · 5영역 12단계</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">모니터링 · 협의록</div>
            <div className="kpi-value">{ov ? `${ov.trial_count} / ${ov.meeting_count}건` : '-'}</div>
            <div className="kpi-subtext">시행기록 → 평가 초안 근거 연계</div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div className="card-title">★ 경은학교 개별화교육계획(IEP) 운영 흐름 (특성 → 5영역·12단계 → 모니터링 → 평가 → 협의록)</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="badge badge-info">작성 = 인쇄 통일 양식</span>
              <Link href="/flowchart" className="btn btn-secondary" style={{ padding: '5px 11px', fontSize: '0.82rem' }}>
                🗺️ IEP운영흐름도 보기 →
              </Link>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(245px, 1fr))', gap: 14 }}>
            {steps.map(s => (
              <Link
                key={s.href}
                href={s.href}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: 16,
                  borderRadius: 12,
                  border: `1.5px solid ${s.color}30`,
                  background: '#fff',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{ background: s.color, color: '#fff', fontWeight: 900, padding: '2px 8px', borderRadius: 6, fontSize: '0.85rem' }}>
                      {s.no}
                    </span>
                    <span style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>{s.title}</span>
                  </div>
                  <p style={{ fontSize: '0.87rem', color: '#475569', marginBottom: 12 }}>{s.desc}</p>
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: s.color }}>{s.stat} →</div>
              </Link>
            ))}
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div className="card-title">⚡ 바로 시작하기 · 현황 점검</div>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              <Link href="/eval-2026" className="btn btn-primary" style={{ justifyContent: 'space-between' }}>
                <span>📝 2026학년도 2학기 평가 도우미 (11-2월 · 2학기 평가)</span>
                <span>→</span>
              </Link>
              <Link href="/flowchart" className="btn btn-secondary" style={{ justifyContent: 'space-between' }}>
                <span>🗺️ IEP운영흐름도 (데이터 흐름 · 알고리즘 한눈에 보기)</span>
                <span>→</span>
              </Link>
              <Link href="/status" className="btn btn-secondary" style={{ justifyContent: 'space-between' }}>
                <span>📊 학급 · 학생 작성 현황판 ({ov ? `${ov.class_count}학급` : '조회'})</span>
                <span>→</span>
              </Link>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">🔗 경은학교 형제 플랫폼 안내 (공통 계정 · 권한)</div>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.7, marginBottom: 12 }}>
              <div>• <strong>경은PBST</strong>, <strong>경은 교과·평가</strong>, <strong>경은 IEP</strong>는 같은 아이디·비밀번호와 동일한 권한(관리자 전교 · 과정부장 과정 · 담임 학급)으로 동작합니다.</div>
              <div>• 모든 문서는 <strong>작성 화면 = 인쇄 양식</strong>으로 통일되어 있으며, 4자리 학생코드만 저장하고 나이스 복사·A4 인쇄·HWPX 저장을 지원합니다.</div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a href={SIBLING_APPS.pbst.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                🛡️ 경은PBST 열기 ↗
              </a>
              <a href={SIBLING_APPS.curriculum.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                📚 경은 교과·평가 열기 ↗
              </a>
            </div>
          </div>
        </div>
      </AppShell>
    </AuthCheck>
  )
}
