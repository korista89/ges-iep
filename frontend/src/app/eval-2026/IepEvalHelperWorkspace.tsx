'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../lib/api'
import {
  buildChecklistDomainNote,
  getConflictingSelection,
  getRecommendedBySelection,
  pruneConflictingSelections,
} from './checklistSentenceBank'

interface ChecklistDomain {
  key: string
  label: string
  options: string[]
}

interface ObservationItem {
  obs_id: string
  subject: string
  competency: string
  period: '8-10월' | '11-2월'
  observed_date: string
  observation: string
  prompt_level: string
  updated_at?: string
}

interface EvalResultItem {
  subject: string
  competency: string
  eval_type: '11-2월' | '2학기'
  used_count: number
  text: string
  updated_at?: string
}

interface NeisCheckResult {
  utf8_bytes: number
  char_count: number
  byte_guide: string
  issues: { level: string; message: string }[]
  replacements: { original: string; suggestion: string; reason: string }[]
  passed: boolean
}

const GRADE_OPTIONS = [
  '유치원',
  '초등학교 1학년',
  '초등학교 2학년',
  '초등학교 3학년',
  '초등학교 4학년',
  '초등학교 5학년',
  '초등학교 6학년',
  '중학교 1학년',
  '중학교 2학년',
  '중학교 3학년',
  '고등학교 1학년',
  '고등학교 2학년',
  '고등학교 3학년',
  '전공과 1학년',
  '전공과 2학년',
]

const PROMPT_LEVELS = [
  '독립 수행',
  '간접 언어 촉구',
  '직접 언어 촉구',
  '시각적 촉구',
  '제스처·포인팅 촉구',
  '모델링(시범)',
  '부분 신체 촉구',
  '전체 신체 촉구',
]

function inferGradeFromClass(cls: string): string {
  const s = (cls || '').trim()
  if (s.startsWith('유')) return '유치원'
  const m = s.match(/^(초|중|고|전)(\d)/)
  if (!m) return '고등학교 2학년'
  const [, prefix, num] = m
  if (prefix === '초') return `초등학교 ${num}학년`
  if (prefix === '중') return `중학교 ${num}학년`
  if (prefix === '고') return `고등학교 ${num}학년`
  return `전공과 ${num}학년`
}

function shortComp(comp: string): string {
  return comp.replace(/역량$/, '')
}

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text || '').length
}

function AutoTextarea({
  value,
  onChange,
  placeholder,
  disabled,
  minRows = 2,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  disabled?: boolean
  minRows?: number
}) {
  const rows = Math.max(minRows, (value || '').split('\n').length + 1)
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      rows={rows}
      style={{
        width: '100%',
        padding: '8px 10px',
        borderRadius: 8,
        border: '1px solid #cbd5e1',
        fontSize: '0.9rem',
        lineHeight: 1.55,
        resize: 'vertical',
        background: disabled ? '#f8fafc' : '#fff',
        color: '#0f172a',
        boxSizing: 'border-box',
      }}
    />
  )
}

export default function IepEvalHelperWorkspace({
  classes,
  classroom,
  onClassroomChange,
}: {
  classes: string[]
  classroom: string
  onClassroomChange: (cls: string) => void
}) {
  const [page, setPage] = useState<1 | 2>(1)
  const [domains, setDomains] = useState<ChecklistDomain[]>([])
  const [allSubjects, setAllSubjects] = useState<string[]>([])
  const [allCompetencies, setAllCompetencies] = useState<string[]>([])
  const [todayKst, setTodayKst] = useState('2026-11-30')

  // 1단계: 학년 · 학기 · 학급 · 학생코드
  const [gradeLabel, setGradeLabel] = useState(() => inferGradeFromClass(classroom))
  const [students, setStudents] = useState<string[]>([])
  const [studentCode, setStudentCode] = useState('')
  const [customCode, setCustomCode] = useState('')

  // 2단계: 학생 참고자료 + IEP 계획 붙여넣기
  const [learningText, setLearningText] = useState('')
  const [iepText, setIepText] = useState('')
  const [planSemester2, setPlanSemester2] = useState('')
  const [planPeriod11_2, setPlanPeriod11_2] = useState('')
  const [profileSavedAt, setProfileSavedAt] = useState('')
  const [refEditing, setRefEditing] = useState(true)

  // 12개 영역 기능 특성 체크리스트
  const [checklist, setChecklist] = useState<Record<string, string[]>>({})
  const [checklistNotes, setChecklistNotes] = useState<Record<string, string>>({})
  const [styleIdxMap, setStyleIdxMap] = useState<Record<string, number>>({})
  const [extracting, setExtracting] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)

  // 연계 과목 + 평가 역량 선택
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['과학'])
  const [selectedCompetencies, setSelectedCompetencies] = useState<string[]>(['지식정보처리역량'])

  // 2페이지: 관찰 근거 + 11-2월/2학기 평가
  const [activeSubject, setActiveSubject] = useState('과학')
  const [activeCompetency, setActiveCompetency] = useState('지식정보처리역량')
  const [observations, setObservations] = useState<ObservationItem[]>([])
  const [obsPeriod, setObsPeriod] = useState<'11-2월' | '8-10월'>('11-2월')
  const [obsDate, setObsDate] = useState('2026-11-30')
  const [obsPrompt, setObsPrompt] = useState('시각적 촉구')
  const [obsText, setObsText] = useState('')
  const [obsExamples, setObsExamples] = useState<string[]>([])
  const [loadingExamples, setLoadingExamples] = useState(false)
  const [savingObs, setSavingObs] = useState(false)

  // 평가문장 (key: `${subject}||${competency}||${eval_type}`)
  const [evalDrafts, setEvalDrafts] = useState<Record<string, string>>({})
  const [generatingKey, setGeneratingKey] = useState('')
  const [savingEvalKey, setSavingEvalKey] = useState('')
  const [neisMap, setNeisMap] = useState<Record<string, NeisCheckResult>>({})

  const [toast, setToast] = useState('')
  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(prev => (prev === msg ? '' : prev)), 4000)
  }, [])

  // 초기 설정 로드
  useEffect(() => {
    apiRequest<{
      checklist_domains: ChecklistDomain[]
      competencies: string[]
      subjects: string[]
      today_kst: string
    }>('eval-helper-2026/config')
      .then(cfg => {
        setDomains(cfg.checklist_domains || [])
        setAllCompetencies(cfg.competencies || [])
        setAllSubjects(cfg.subjects || [])
        if (cfg.today_kst) {
          setTodayKst(cfg.today_kst)
          setObsDate(cfg.today_kst)
        }
      })
      .catch(() => {})
  }, [])

  // 학급 변경 시 학년 자동 추론 및 학생 목록 로드
  useEffect(() => {
    if (!classroom) return
    setGradeLabel(inferGradeFromClass(classroom))
    apiRequest<{ students?: string[] }>(`roster?classroom=${encodeURIComponent(classroom)}`)
      .then(res => {
        const list = res.students || []
        setStudents(list)
        if (list.length > 0) {
          setStudentCode(prev => (list.includes(prev) ? prev : list[0]))
        } else {
          setStudentCode('')
        }
      })
      .catch(() => {
        setStudents([])
      })
  }, [classroom])

  // 학생 변경 시 저장된 프로필·관찰·평가결과 로드 (이전 학생 자료 승계 금지)
  const loadStudentWorkspace = useCallback(
    async (cls: string, code: string) => {
      if (!cls || !/^\d{4}$/.test(code)) return
      setLearningText('')
      setIepText('')
      setPlanSemester2('')
      setPlanPeriod11_2('')
      setChecklist({})
      setChecklistNotes({})
      setProfileSavedAt('')
      setRefEditing(true)
      setObservations([])
      setEvalDrafts({})
      setNeisMap({})
      try {
        const [profRes, obsRes, evalRes] = await Promise.all([
          apiRequest<{ profile: Record<string, unknown> | null }>(
            `eval-helper-2026/profile?classroom=${encodeURIComponent(cls)}&code=${encodeURIComponent(code)}`
          ),
          apiRequest<{ observations: ObservationItem[] }>(
            `eval-helper-2026/observations?classroom=${encodeURIComponent(cls)}&code=${encodeURIComponent(code)}`
          ),
          apiRequest<{ results: EvalResultItem[] }>(
            `eval-helper-2026/results?classroom=${encodeURIComponent(cls)}&code=${encodeURIComponent(code)}`
          ),
        ])
        const p = profRes.profile
        if (p) {
          if (typeof p.grade_label === 'string' && p.grade_label) setGradeLabel(p.grade_label)
          setLearningText(String(p.learning_text || ''))
          setIepText(String(p.iep_text || ''))
          setPlanSemester2(String(p.plan_semester2 || ''))
          setPlanPeriod11_2(String(p.plan_period_11_2 || ''))
          setChecklist((p.checklist as Record<string, string[]>) || {})
          setChecklistNotes((p.checklist_notes as Record<string, string>) || {})
          const subs = Array.isArray(p.selected_subjects) && p.selected_subjects.length > 0
            ? (p.selected_subjects as string[])
            : ['과학']
          const comps = Array.isArray(p.selected_competencies) && p.selected_competencies.length > 0
            ? (p.selected_competencies as string[])
            : ['지식정보처리역량']
          setSelectedSubjects(subs)
          setSelectedCompetencies(comps)
          setActiveSubject(subs[0])
          setActiveCompetency(comps[0])
          setProfileSavedAt(String(p.updated_at || ''))
          setRefEditing(false)
        }
        setObservations(obsRes.observations || [])
        const draftMap: Record<string, string> = {}
        for (const r of evalRes.results || []) {
          draftMap[`${r.subject}||${r.competency}||${r.eval_type}`] = r.text
        }
        setEvalDrafts(draftMap)
      } catch {
        showToast('학생 저장 자료를 불러오는 중 오류가 발생했습니다.')
      }
    },
    [showToast]
  )

  useEffect(() => {
    if (classroom && /^\d{4}$/.test(studentCode)) {
      void loadStudentWorkspace(classroom, studentCode)
    }
  }, [classroom, studentCode, loadStudentWorkspace])

  const filledDomainCount = useMemo(
    () => domains.filter(d => (checklist[d.key] || []).length > 0).length,
    [domains, checklist]
  )

  const handleToggleOption = (domKey: string, domLabel: string, opt: string) => {
    setChecklist(prev => {
      const cur = prev[domKey] || []
      const exists = cur.includes(opt)
      let nextMap: Record<string, string[]>
      let affected: string[] = [domKey]
      if (exists) {
        nextMap = { ...prev, [domKey]: cur.filter(x => x !== opt) }
      } else {
        const { nextChecklist, affectedDomains } = pruneConflictingSelections(domKey, opt, prev)
        nextMap = {
          ...nextChecklist,
          [domKey]: [...(nextChecklist[domKey] || []), opt],
        }
        affected = Array.from(new Set([domKey, ...affectedDomains]))
      }
      setChecklistNotes(prevNotes => {
        const updated = { ...prevNotes }
        for (const k of affected) {
          const domObj = domains.find(d => d.key === k)
          updated[k] = buildChecklistDomainNote(k, domObj?.label || k, nextMap[k] || [], styleIdxMap[k] || 0)
        }
        return updated
      })
      return nextMap
    })
  }

  const handleCycleStyle = (domKey: string, domLabel: string) => {
    const nextIdx = ((styleIdxMap[domKey] || 0) + 1) % 3
    setStyleIdxMap(prev => ({ ...prev, [domKey]: nextIdx }))
    setChecklistNotes(prev => ({
      ...prev,
      [domKey]: buildChecklistDomainNote(domKey, domLabel, checklist[domKey] || [], nextIdx),
    }))
  }

  const handleFillUncheckedUnknown = () => {
    const nextChecklist = { ...checklist }
    const nextNotes = { ...checklistNotes }
    for (const d of domains) {
      if (!nextChecklist[d.key] || nextChecklist[d.key].length === 0) {
        nextChecklist[d.key] = ['미확인']
        nextNotes[d.key] = buildChecklistDomainNote(d.key, d.label, ['미확인'], 0)
      }
    }
    setChecklist(nextChecklist)
    setChecklistNotes(nextNotes)
    showToast("미선택 영역을 '미확인'으로 채웠습니다.")
  }

  const handleExtractClues = async () => {
    setExtracting(true)
    try {
      const res = await apiRequest<{
        recommended_checklist: Record<string, string[]>
        warnings: string[]
      }>('eval-helper-2026/extract-clues', {
        learning_text: learningText,
        iep_text: iepText,
        plan_semester2: planSemester2,
        plan_period_11_2: planPeriod11_2,
        checklist,
      })
      const rec = res.recommended_checklist || {}
      let nextChecklist = { ...checklist }
      for (const [domKey, opts] of Object.entries(rec)) {
        for (const opt of opts) {
          if (!(nextChecklist[domKey] || []).includes(opt)) {
            const { nextChecklist: pruned } = pruneConflictingSelections(domKey, opt, nextChecklist)
            nextChecklist = { ...pruned, [domKey]: [...(pruned[domKey] || []), opt] }
          }
        }
      }
      const nextNotes = { ...checklistNotes }
      for (const d of domains) {
        if ((nextChecklist[d.key] || []).length > 0) {
          nextNotes[d.key] = buildChecklistDomainNote(d.key, d.label, nextChecklist[d.key], styleIdxMap[d.key] || 0)
        }
      }
      setChecklist(nextChecklist)
      setChecklistNotes(nextNotes)
      showToast('기존 자료에서 수행단서를 추출하여 기능 특성 체크리스트에 반영했습니다.')
    } catch {
      showToast('수행단서 추출 중 오류가 발생했습니다.')
    } finally {
      setExtracting(false)
    }
  }

  const handleSaveProfile = async () => {
    if (!classroom || !/^\d{4}$/.test(studentCode)) {
      showToast('먼저 학급과 4자리 학생코드를 선택해 주세요.')
      return
    }
    setSavingProfile(true)
    try {
      const res = await apiRequest<{ ok: boolean; profile: { updated_at?: string } }>('eval-helper-2026/profile', {
        year: '2026',
        semester: '2학기',
        classroom,
        code: studentCode,
        grade_label: gradeLabel,
        learning_text: learningText,
        iep_text: iepText,
        plan_semester2: planSemester2,
        plan_period_11_2: planPeriod11_2,
        checklist,
        checklist_notes: checklistNotes,
        selected_subjects: selectedSubjects,
        selected_competencies: selectedCompetencies,
      })
      setProfileSavedAt(res.profile?.updated_at || new Date().toISOString())
      setRefEditing(false)
      showToast(`학생 ${studentCode}의 참고자료·IEP 계획·기능 특성을 저장했습니다.`)
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : '저장에 실패했습니다.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleGoPage2 = () => {
    if (!classroom || !/^\d{4}$/.test(studentCode)) {
      showToast('1단계에서 학급과 4자리 학생코드를 먼저 선택해 주세요.')
      return
    }
    if (selectedSubjects.length === 0) {
      showToast('연계 과목을 1개 이상 선택해 주세요.')
      return
    }
    if (selectedCompetencies.length === 0) {
      showToast('평가 역량을 1개 이상 선택해 주세요.')
      return
    }
    if (!selectedSubjects.includes(activeSubject)) setActiveSubject(selectedSubjects[0])
    if (!selectedCompetencies.includes(activeCompetency)) setActiveCompetency(selectedCompetencies[0])
    setPage(2)
  }

  // 현재 [과목][역량] 관찰 근거 필터링
  const currentPairObs = useMemo(
    () => observations.filter(o => o.subject === activeSubject && o.competency === activeCompetency),
    [observations, activeSubject, activeCompetency]
  )
  const obs11_2 = useMemo(() => currentPairObs.filter(o => o.period === '11-2월'), [currentPairObs])
  const obs8_10 = useMemo(() => currentPairObs.filter(o => o.period === '8-10월'), [currentPairObs])

  const handleLoadObsExamples = async () => {
    setLoadingExamples(true)
    try {
      const res = await apiRequest<{ examples: string[] }>('eval-helper-2026/suggest-observations', {
        subject: activeSubject,
        competency: activeCompetency,
        period: obsPeriod,
        plan_semester2: planSemester2,
        plan_period_11_2: planPeriod11_2,
        checklist,
        checklist_notes: checklistNotes,
        learning_text: learningText,
        iep_text: iepText,
      })
      setObsExamples(res.examples || [])
    } catch {
      showToast('관찰 예시문장 제안 중 오류가 발생했습니다.')
    } finally {
      setLoadingExamples(false)
    }
  }

  const handleSaveObservation = async () => {
    if (!obsText.trim()) {
      showToast('관찰 근거 내용을 입력해 주세요.')
      return
    }
    setSavingObs(true)
    try {
      const res = await apiRequest<{ ok: boolean; observation: ObservationItem }>('eval-helper-2026/observations', {
        year: '2026',
        semester: '2학기',
        classroom,
        code: studentCode,
        subject: activeSubject,
        competency: activeCompetency,
        period: obsPeriod,
        observed_date: obsDate || todayKst,
        observation: obsText.trim(),
        prompt_level: obsPrompt,
      })
      setObservations(prev => [res.observation, ...prev])
      setObsText('')
      showToast('관찰 근거가 저장되었습니다.')
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : '관찰 근거 저장에 실패했습니다.')
    } finally {
      setSavingObs(false)
    }
  }

  const handleDeleteObservation = async (obsId: string) => {
    try {
      await apiRequest('eval-helper-2026/observations/delete', {
        year: '2026',
        semester: '2학기',
        classroom,
        code: studentCode,
        obs_id: obsId,
      })
      setObservations(prev => prev.filter(o => o.obs_id !== obsId))
      showToast('관찰 근거를 삭제했습니다.')
    } catch {
      showToast('삭제에 실패했습니다.')
    }
  }

  const handleGenerateEval = async (evalType: '11-2월' | '2학기') => {
    const key = `${activeSubject}||${activeCompetency}||${evalType}`
    const sourceObs = evalType === '11-2월' ? obs11_2 : currentPairObs
    if (sourceObs.length === 0) {
      showToast(
        evalType === '11-2월'
          ? '11-2월 관찰 근거를 1건 이상 먼저 저장해 주세요.'
          : '2학기 평가 생성을 위해 관찰 근거를 1건 이상 먼저 저장해 주세요.'
      )
      return
    }
    setGeneratingKey(key)
    try {
      const res = await apiRequest<{ draft: string; message?: string }>('eval-helper-2026/generate-eval', {
        classroom,
        code: studentCode,
        subject: activeSubject,
        competency: activeCompetency,
        eval_type: evalType,
        observations: sourceObs,
        plan_semester2: planSemester2,
        plan_period_11_2: planPeriod11_2,
        checklist,
        checklist_notes: checklistNotes,
        learning_text: learningText,
        iep_text: iepText,
      })
      if (res.draft) {
        setEvalDrafts(prev => ({ ...prev, [key]: res.draft }))
      }
      if (res.message) showToast(res.message)
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'AI 초안 생성 중 오류가 발생했습니다.')
    } finally {
      setGeneratingKey('')
    }
  }

  const handleSaveEval = async (evalType: '11-2월' | '2학기') => {
    const key = `${activeSubject}||${activeCompetency}||${evalType}`
    const text = evalDrafts[key] || ''
    const usedCount = evalType === '11-2월' ? obs11_2.length : currentPairObs.length
    setSavingEvalKey(key)
    try {
      await apiRequest('eval-helper-2026/results', {
        year: '2026',
        semester: '2학기',
        classroom,
        code: studentCode,
        subject: activeSubject,
        competency: activeCompetency,
        eval_type: evalType,
        used_count: usedCount,
        text,
      })
      showToast(`[${activeSubject}][${shortComp(activeCompetency)}] ${evalType} 평가를 저장했습니다.`)
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : '평가 저장에 실패했습니다.')
    } finally {
      setSavingEvalKey('')
    }
  }

  const handleCheckNeis = async (evalType: '11-2월' | '2학기') => {
    const key = `${activeSubject}||${activeCompetency}||${evalType}`
    const text = evalDrafts[key] || ''
    try {
      const res = await apiRequest<NeisCheckResult>('eval-helper-2026/check-neis', {
        text,
        school_level: gradeLabel.slice(0, 2) || '고등',
      })
      setNeisMap(prev => ({ ...prev, [key]: res }))
    } catch {
      showToast('NEIS 검사 중 오류가 발생했습니다.')
    }
  }

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`${label} 복사했습니다. 나이스(NEIS)에 붙여 넣으세요.`)
    } catch {
      showToast('복사에 실패했습니다.')
    }
  }

  const key11_2 = `${activeSubject}||${activeCompetency}||11-2월`
  const keySem2 = `${activeSubject}||${activeCompetency}||2학기`

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            zIndex: 999,
            background: '#0f172a',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 10,
            fontSize: '0.88rem',
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(15,23,42,0.25)',
          }}
        >
          {toast}
        </div>
      )}

      {/* 상단 2페이지 스텝 네비게이션 */}
      <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setPage(1)}
            className={page === 1 ? 'btn btn-primary' : 'btn btn-secondary'}
          >
            1페이지 · 학생·참고자료·특성·과목/역량
          </button>
          <button
            type="button"
            onClick={handleGoPage2}
            className={page === 2 ? 'btn btn-primary' : 'btn btn-secondary'}
          >
            2페이지 · 관찰 근거 · AI IEP 평가 ({observations.length}건)
          </button>
        </div>
        <div style={{ fontSize: '0.84rem', color: '#475569' }}>
          {classroom} · 학생 {studentCode || '미선택'} · 2026학년도 2학기
        </div>
      </div>

      {/* ===================== 1페이지 ===================== */}
      {page === 1 && (
        <div style={{ display: 'grid', gap: 16 }}>
          {/* 1단계. 학년 · 학생 선택 */}
          <div className="card">
            <h2 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: 12 }}>1단계. 학년 · 학생 선택</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4 }}>학년 *</label>
                <select className="form-select" value={gradeLabel} onChange={e => setGradeLabel(e.target.value)} style={{ width: '100%' }}>
                  {GRADE_OPTIONS.map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4 }}>학기</label>
                <input className="form-input" value="2026학년도 2학기" readOnly style={{ width: '100%', background: '#f8fafc' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4 }}>학급</label>
                <select className="form-select" value={classroom} onChange={e => onClassroomChange(e.target.value)} style={{ width: '100%' }}>
                  {classes.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4 }}>학생코드 (4자리)</label>
                {students.length > 0 ? (
                  <select className="form-select" value={studentCode} onChange={e => setStudentCode(e.target.value)} style={{ width: '100%' }}>
                    {students.map(s => (
                      <option key={s} value={s}>학생 {s}</option>
                    ))}
                  </select>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="form-input"
                      placeholder="예: 4211"
                      maxLength={4}
                      value={customCode}
                      onChange={e => {
                        const v = e.target.value.replace(/\D/g, '').slice(0, 4)
                        setCustomCode(v)
                        if (v.length === 4) setStudentCode(v)
                      }}
                      style={{ width: '100%' }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 2단계. 학생 참고자료 및 기존 IEP 계획 붙여넣기 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>2단계. 학생 참고자료 및 기존 IEP 계획 (복사·붙여넣기)</h2>
                {profileSavedAt && <span className="badge badge-success">✓ 저장됨</span>}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {!refEditing && (
                  <button type="button" className="btn btn-secondary" onClick={() => setRefEditing(true)}>
                    수정
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => document.getElementById('checklist-section')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  기존자료 없이 바로 기능 특성 체크리스트 작성
                </button>
                <button type="button" className="btn btn-primary" onClick={handleExtractClues} disabled={extracting}>
                  {extracting ? '추출 중...' : '기존 자료로 수행단서 추출'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: 6 }}>
                  학생정보 및 이해자료 붙여넣기 (학습·생활면)
                </label>
                <AutoTextarea
                  value={learningText}
                  onChange={setLearningText}
                  disabled={!refEditing}
                  minRows={4}
                  placeholder="2026 학생정보 및 이해자료(학습·생활면) 내용을 붙여넣으세요. (실명·진단명 제외)"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: 6 }}>
                  기존 IEP 평가문장 붙여넣기 (8-10월 평가 등)
                </label>
                <AutoTextarea
                  value={iepText}
                  onChange={setIepText}
                  disabled={!refEditing}
                  minRows={4}
                  placeholder="기존에 작성한 IEP 평가 문장(8-10월 평가 등)을 붙여넣으세요."
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: 6, color: '#1d4ed8' }}>
                  2학기 IEP 계획 붙여넣기 (이미 작성한 문서)
                </label>
                <AutoTextarea
                  value={planSemester2}
                  onChange={setPlanSemester2}
                  disabled={!refEditing}
                  minRows={4}
                  placeholder="이미 작성한 2학기 IEP 계획(학기 현행수준, 2학기 목표 등)을 복사해 붙여넣으세요."
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: 6, color: '#1d4ed8' }}>
                  11-2월 IEP 계획 붙여넣기 (이미 작성한 문서)
                </label>
                <AutoTextarea
                  value={planPeriod11_2}
                  onChange={setPlanPeriod11_2}
                  disabled={!refEditing}
                  minRows={4}
                  placeholder="이미 작성한 11-2월 IEP 계획(목표, 내용, 방법, 평가 계획 등)을 복사해 붙여넣으세요."
                />
              </div>
            </div>
          </div>

          {/* 12개 영역 기능 특성 체크리스트 */}
          <div id="checklist-section" className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
                  기능 특성 체크리스트 ({filledDomainCount}/{domains.length}개 영역 작성됨)
                </h2>
                <span style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 700 }}>● 푸른색: 연관 추천</span>
                <span style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 700 }}>● 붉은색: 동시 해당 불가</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={handleFillUncheckedUnknown}>
                  미선택 영역 &apos;미확인&apos; 일괄 채우기
                </button>
                <button type="button" className="btn btn-primary" onClick={handleSaveProfile} disabled={savingProfile}>
                  {savingProfile ? '저장 중...' : '저장'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              {domains.map(dom => {
                const picked = checklist[dom.key] || []
                return (
                  <div
                    key={dom.key}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: picked.length > 0 ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
                      background: '#f8fafc',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: '0.94rem', color: '#0f172a' }}>
                        {dom.label} {picked.length > 0 ? '✓' : ''}
                      </strong>
                      {picked.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleCycleStyle(dom.key, dom.label)}
                          style={{
                            fontSize: '0.78rem',
                            padding: '3px 8px',
                            borderRadius: 6,
                            border: '1px solid #cbd5e1',
                            background: '#fff',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          다른 표현 ↻
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                      {dom.options.map(opt => {
                        const isSelected = picked.includes(opt)
                        const conflict = !isSelected ? getConflictingSelection(dom.key, opt, checklist) : null
                        const recommended = !isSelected && !conflict ? getRecommendedBySelection(dom.key, opt, checklist) : null
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleToggleOption(dom.key, dom.label, opt)}
                            title={
                              conflict
                                ? `동시 해당 불가: '${conflict}'과(와) 충돌 (클릭 시 기존 충돌 항목 해제)`
                                : recommended
                                  ? `연관 추천: '${recommended}' 선택과 연관`
                                  : ''
                            }
                            style={{
                              padding: '5px 10px',
                              borderRadius: 999,
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                              fontWeight: isSelected ? 700 : 500,
                              border: isSelected
                                ? '1.5px solid #1d4ed8'
                                : conflict
                                  ? '1px dashed #ef4444'
                                  : recommended
                                    ? '1.5px solid #3b82f6'
                                    : '1px solid #cbd5e1',
                              background: isSelected
                                ? '#1d4ed8'
                                : conflict
                                  ? '#fef2f2'
                                  : recommended
                                    ? '#eff6ff'
                                    : '#fff',
                              color: isSelected
                                ? '#fff'
                                : conflict
                                  ? '#b91c1c'
                                  : recommended
                                    ? '#1d4ed8'
                                    : '#334155',
                              opacity: conflict ? 0.72 : 1,
                            }}
                          >
                            {opt}
                          </button>
                        )
                      })}
                    </div>
                    <AutoTextarea
                      value={checklistNotes[dom.key] || ''}
                      onChange={v => setChecklistNotes(prev => ({ ...prev, [dom.key]: v }))}
                      minRows={2}
                      placeholder="위 항목을 선택하면 기능 특성 문장이 자동으로 채워지며, 직접 수정할 수 있습니다."
                    />
                  </div>
                )
              })}
            </div>

            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                작성 중인 내용을 저장해 두면 나중에 다시 들어와 이어서 작성할 수 있습니다.
              </span>
              <button type="button" className="btn btn-primary" onClick={handleSaveProfile} disabled={savingProfile}>
                {savingProfile ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>

          {/* 연계 과목 선택 + 평가 역량 선택 + 다음 페이지 이동 */}
          <div className="card">
            <div style={{ display: 'grid', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                  <h2 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>
                    연계 과목 선택 ({selectedSubjects.length}/{allSubjects.length})
                  </h2>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setSelectedSubjects([...allSubjects])}>
                      전체 선택
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => setSelectedSubjects([])}>
                      전체 해제
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {allSubjects.map(subj => {
                    const on = selectedSubjects.includes(subj)
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() =>
                          setSelectedSubjects(prev => (prev.includes(subj) ? prev.filter(x => x !== subj) : [...prev, subj]))
                        }
                        style={{
                          padding: '7px 14px',
                          borderRadius: 8,
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          border: on ? '2px solid #2563eb' : '1px solid #cbd5e1',
                          background: on ? '#2563eb' : '#fff',
                          color: on ? '#fff' : '#334155',
                        }}
                      >
                        {on ? '✓ ' : ''}{subj}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <h2 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 8 }}>
                  평가 역량 선택 ({selectedCompetencies.length}/{allCompetencies.length})
                </h2>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {allCompetencies.map(comp => {
                    const on = selectedCompetencies.includes(comp)
                    return (
                      <button
                        key={comp}
                        type="button"
                        onClick={() =>
                          setSelectedCompetencies(prev => (prev.includes(comp) ? prev.filter(x => x !== comp) : [...prev, comp]))
                        }
                        style={{
                          padding: '7px 14px',
                          borderRadius: 8,
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          border: on ? '2px solid #059669' : '1px solid #cbd5e1',
                          background: on ? '#059669' : '#fff',
                          color: on ? '#fff' : '#334155',
                        }}
                      >
                        {on ? '✓ ' : ''}{comp}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="btn btn-primary" onClick={handleGoPage2} style={{ padding: '10px 20px', fontSize: '0.96rem' }}>
                  다음 페이지: 관찰 근거 · AI IEP 평가 작성 →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 2페이지 ===================== */}
      {page === 2 && (
        <div style={{ display: 'grid', gap: 16 }}>
          {/* 과목 · 역량 선택 바 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <strong style={{ fontSize: '1rem' }}>
                작성 대상: [{activeSubject}][{shortComp(activeCompetency)}]
              </strong>
              <button type="button" className="btn btn-secondary" onClick={() => setPage(1)}>
                ← 1페이지: 학생·참고자료·특성 수정
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569', alignSelf: 'center' }}>과목:</span>
              {selectedSubjects.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setActiveSubject(s)}
                  className={activeSubject === s ? 'btn btn-primary' : 'btn btn-secondary'}
                >
                  {s}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569', alignSelf: 'center' }}>역량:</span>
              {selectedCompetencies.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setActiveCompetency(c)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    border: activeCompetency === c ? '2px solid #059669' : '1px solid #cbd5e1',
                    background: activeCompetency === c ? '#059669' : '#fff',
                    color: activeCompetency === c ? '#fff' : '#334155',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* 누가기록 방식 관찰 근거 작성 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
                [{activeSubject}][{shortComp(activeCompetency)}] 관찰 근거 작성 (총 {currentPairObs.length}건 · 11-2월 {obs11_2.length}건 / 8-10월 {obs8_10.length}건)
              </h2>
              <button type="button" className="btn btn-secondary" onClick={handleLoadObsExamples} disabled={loadingExamples}>
                {loadingExamples ? '예시 생성 중...' : '✨ 학생 특성 기반 관찰 예시 제안'}
              </button>
            </div>

            {obsExamples.length > 0 && (
              <div style={{ marginBottom: 12, padding: 10, background: '#eff6ff', borderRadius: 8, border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1d4ed8', marginBottom: 6 }}>
                  클릭하면 아래 관찰 근거 입력창에 반영됩니다 (실제 관찰 사실에 맞게 수정 후 저장하세요):
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {obsExamples.map((ex, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setObsText(ex)}
                      style={{
                        textAlign: 'left',
                        padding: '6px 10px',
                        borderRadius: 6,
                        border: '1px solid #93c5fd',
                        background: '#fff',
                        cursor: 'pointer',
                        fontSize: '0.86rem',
                        color: '#1e293b',
                      }}
                    >
                      + {ex}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>관찰 시기</label>
                <select className="form-select" value={obsPeriod} onChange={e => setObsPeriod(e.target.value as '11-2월' | '8-10월')} style={{ width: '100%' }}>
                  <option value="11-2월">11-2월</option>
                  <option value="8-10월">8-10월</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>관찰일</label>
                <input type="date" className="form-input" value={obsDate} max={todayKst} onChange={e => setObsDate(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>촉구 수준</label>
                <select className="form-select" value={obsPrompt} onChange={e => setObsPrompt(e.target.value)} style={{ width: '100%' }}>
                  {PROMPT_LEVELS.map(pl => (
                    <option key={pl} value={pl}>{pl}</option>
                  ))}
                </select>
              </div>
            </div>

            <AutoTextarea
              value={obsText}
              onChange={setObsText}
              minRows={3}
              placeholder="누가기록을 입력하듯 실제 관찰한 활동 상황, 학생 반응, 의사소통 방식, 촉구 수준을 구체적으로 작성하세요."
            />

            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={handleSaveObservation} disabled={savingObs}>
                {savingObs ? '저장 중...' : '실제 수행 확인 후 저장'}
              </button>
            </div>

            {currentPairObs.length > 0 && (
              <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
                {currentPairObs.map(o => (
                  <div
                    key={o.obs_id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: '0.88rem' }}>
                      <div style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 700, marginBottom: 2 }}>
                        [{o.period}] {o.observed_date} {o.prompt_level ? `· ${o.prompt_level}` : ''}
                      </div>
                      <div>{o.observation}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button type="button" className="btn btn-secondary" onClick={() => handleCopy(o.observation, '관찰 근거를')} style={{ padding: '3px 8px', fontSize: '0.76rem' }}>
                        복사
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => handleDeleteObservation(o.obs_id)} style={{ padding: '3px 8px', fontSize: '0.76rem', color: '#b91c1c' }}>
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 11-2월 평가 & 2학기 평가 생성 카드 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
            {([
              { type: '11-2월' as const, key: key11_2, count: obs11_2.length, title: `[${activeSubject}][${shortComp(activeCompetency)}] 11-2월 평가 (${obs11_2.length}건 기반)` },
              { type: '2학기' as const, key: keySem2, count: currentPairObs.length, title: `[${activeSubject}][${shortComp(activeCompetency)}] 2학기 평가 (${currentPairObs.length}건 기반)` },
            ]).map(card => {
              const val = evalDrafts[card.key] || ''
              const neis = neisMap[card.key]
              return (
                <div key={card.type} className="card" style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>{card.title}</h3>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleGenerateEval(card.type)}
                      disabled={generatingKey === card.key}
                    >
                      {generatingKey === card.key ? 'AI 생성 중...' : `✨ AI ${card.type} 평가 초안 생성`}
                    </button>
                  </div>

                  <AutoTextarea
                    value={val}
                    onChange={v => setEvalDrafts(prev => ({ ...prev, [card.key]: v }))}
                    minRows={5}
                    placeholder={`${card.title} 문장이 여기에 생성됩니다. 관찰 근거와 대조하여 직접 수정한 뒤 저장·복사하세요.`}
                  />

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                      {val.length}자 · {utf8Bytes(val)}Byte (UTF-8)
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-secondary" onClick={() => handleCheckNeis(card.type)}>
                        NEIS 검사
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleSaveEval(card.type)}
                        disabled={savingEvalKey === card.key}
                      >
                        {savingEvalKey === card.key ? '저장 중...' : '저장'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => handleCopy(val, `${card.title} 문장을`)}>
                        나이스 복사
                      </button>
                    </div>
                  </div>

                  {neis && (
                    <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>{neis.byte_guide}</div>
                      {neis.issues.length === 0 ? (
                        <div style={{ color: '#047857', fontWeight: 700 }}>✓ 특이 지적 사항 없음</div>
                      ) : (
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {neis.issues.map((iss, i) => (
                            <li key={i} style={{ color: iss.level === 'error' ? '#b91c1c' : '#b45309' }}>
                              {iss.message}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
