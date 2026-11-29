'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AuthCheck, useAuth } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import { apiRequest } from '../lib/api'
import { DEFAULT_SCHOOL_YEAR, SCHOOL_YEARS } from '../constants'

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

export default function StatusPage() {
  const { user, setClassroom, scopeLabel } = useAuth()
  const router = useRouter()
  const [year, setYear] = useState<string>(DEFAULT_SCHOOL_YEAR)
  const [ov, setOv] = useState<Overview | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!user) return
    let active = true
    apiRequest<Overview>(`overview?year=${encodeURIComponent(year)}`)
      .then(data => {
        if (active) setOv(data)
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : '현황을 불러오지 못했습니다.')
      })
    return () => {
      active = false
    }
  }, [user, year, reload])

  async function syncRoster() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      type Changes = { students: number; classes: number; added: number; moved: number; removed: number; confirmation: string }
      const counts = await apiRequest<Changes>('classes/students/sync-pbst', {})
      if (
        (counts.moved || counts.removed) &&
        !window.confirm(`추가 ${counts.added}명 · 학급 이동 ${counts.moved}명 · 재학 명단 제외 ${counts.removed}명입니다. 반영할까요?`)
      ) {
        return
      }
      if (counts.added || counts.moved || counts.removed) {
        await apiRequest('classes/students/sync-pbst?apply=true&confirmation=' + counts.confirmation, {})
      }
      setNotice(`재학생 ${counts.students}명 · ${counts.classes}학급을 동기화했습니다.`)
      setReload(v => v + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : '명단 동기화에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  function openClass(cls: string, path: string) {
    setClassroom(cls)
    router.push(path)
  }

  return (
    <AuthCheck>
      <AppShell
        currentPage="status"
        title="학급 · 학생 IEP 작성 현황판"
        subtitle={`담당 범위: ${scopeLabel()} · 학급을 누르면 해당 학급 문서로 바로 이동합니다`}
        headerActions={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select className="form-select" value={year} onChange={e => setYear(e.target.value)} aria-label="학년도">
              {SCHOOL_YEARS.map(y => (
                <option key={y} value={y}>
                  {y}학년도
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-secondary" onClick={() => setReload(v => v + 1)}>
              새로고침
            </button>
            {user?.can_sync_roster && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void syncRoster()}>
                PBST 재학생 명단 동기화
              </button>
            )}
          </div>
        }
      >
        {error && (
          <div className="card" role="alert" style={{ marginBottom: 14, background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c', fontWeight: 700 }}>
            {error}
          </div>
        )}
        {notice && (
          <div className="card" role="status" style={{ marginBottom: 14, background: '#ecfdf5', borderColor: '#a7f3d0', color: '#047857', fontWeight: 700 }}>
            {notice}
          </div>
        )}

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">조회 학급 · 재학생</div>
            <div className="kpi-value">{ov ? `${ov.class_count}학급 · ${ov.student_count}명` : '-'}</div>
            <div className="kpi-subtext">담당 범위 기준</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">2026 평가 작성</div>
            <div className="kpi-value">{ov ? `${ov.eval2026_count}건` : '-'}</div>
            <div className="kpi-subtext">작성 학생 {ov?.eval2026_students ?? 0}명</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">학생 특성 · IEP 5영역</div>
            <div className="kpi-value">{ov ? `${ov.profile_count}명 / ${ov.iep_count}건` : '-'}</div>
            <div className="kpi-subtext">{year}학년도</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">시행기록 · 협의록</div>
            <div className="kpi-value">{ov ? `${ov.trial_count} / ${ov.meeting_count}건` : '-'}</div>
            <div className="kpi-subtext">{year}학년도</div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">학급별 IEP 문서 작성 현황 ({year}학년도)</div>
            <span className="badge badge-neutral">{ov ? `${ov.by_class.length}개 학급` : '불러오는 중'}</span>
          </div>
          <div className="table-container">
            <table className="dense-table">
              <thead>
                <tr>
                  <th>학급</th>
                  <th>재학생</th>
                  <th>2026 평가</th>
                  <th>학생 특성</th>
                  <th>IEP 5영역</th>
                  <th>시행기록</th>
                  <th>협의록</th>
                  <th>바로 이동</th>
                </tr>
              </thead>
              <tbody>
                {(ov?.by_class || []).map(row => (
                  <tr key={row.classroom}>
                    <td>
                      <strong>{row.classroom}</strong>
                    </td>
                    <td>{row.student_count}명</td>
                    <td>
                      {row.eval2026_count}건 ({row.eval2026_students}명)
                    </td>
                    <td>
                      <span className={`badge ${row.profile_count > 0 ? 'badge-ok' : 'badge-neutral'}`}>{row.profile_count}명</span>
                    </td>
                    <td>
                      <span className={`badge ${row.iep_count > 0 ? 'badge-info' : 'badge-neutral'}`}>
                        {row.iep_count}건 ({row.iep_students}명)
                      </span>
                    </td>
                    <td>{row.trial_count}건</td>
                    <td>{row.meeting_count}건</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.78rem' }} onClick={() => openClass(row.classroom, '/eval-2026')}>
                          2026평가
                        </button>
                        <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.78rem' }} onClick={() => openClass(row.classroom, '/iep')}>
                          IEP작성
                        </button>
                        <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.78rem' }} onClick={() => openClass(row.classroom, '/monitoring')}>
                          시행기록
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {ov && ov.by_class.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ color: '#64748b', textAlign: 'center', padding: 20 }}>
                      조회 가능한 담당 학급이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </AppShell>
    </AuthCheck>
  )
}
