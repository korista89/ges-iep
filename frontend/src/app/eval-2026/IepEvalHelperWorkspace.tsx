'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { PbstClipboardImport } from '../components/PbstClipboardImport'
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

/** 마우스 오버 시 쉬운 설명을 보여주는 공용 툴팁 컴포넌트 (교과 평가 도우미 동일 규격) */
function HelpTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', marginLeft: 5, verticalAlign: 'middle' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={text}
        onClick={e => {
          e.preventDefault()
          setOpen(v => !v)
        }}
        style={{
          width: 18,
          height: 18,
          borderRadius: '50%',
          border: '1px solid #94a3b8',
          background: '#f8fafc',
          color: '#475569',
          fontSize: '0.7rem',
          fontWeight: 800,
          lineHeight: '16px',
          textAlign: 'center',
          padding: 0,
          cursor: 'help',
        }}
      >
        ?
      </button>
      {open && (
        <span
          role="tooltip"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 6px)',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 260,
            padding: '8px 10px',
            borderRadius: 8,
            background: '#0f172a',
            color: '#f8fafc',
            fontSize: '0.77rem',
            fontWeight: 500,
            lineHeight: 1.45,
            boxShadow: '0 8px 20px rgba(0,0,0,0.22)',
            zIndex: 999,
            pointerEvents: 'none',
            whiteSpace: 'normal',
            textAlign: 'left',
          }}
        >
          {text}
        </span>
      )}
    </span>
  )
}

/** 내용 길이에 따라 높이가 자동으로 아래로 늘어나는 textarea (교과 평가 도우미 동일 규격) */
function AutoGrowTextarea({
  value,
  onChange,
  readOnly,
  placeholder,
  minHeight = 108,
  style,
}: {
  value: string
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
  readOnly?: boolean
  placeholder?: string
  minHeight?: number
  style?: React.CSSProperties
}) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, minHeight)}px`
  }, [value, minHeight])

  return (
    <textarea
      ref={ref}
      rows={5}
      readOnly={readOnly}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      style={{
        ...style,
        minHeight,
        overflow: 'hidden',
        resize: 'none',
      }}
    />
  )
}

export default function IepEvalHelperWorkspace({
  classes,
  classroom,
  onClassroomChange,
  isAdmin = false,
}: {
  classes: string[]
  classroom: string
  onClassroomChange: (cls: string) => void
  isAdmin?: boolean
}) {
  const isClassAccountLocked = !isAdmin && classes.length <= 1
  const [stepPage, setStepPage] = useState<1 | 2>(1)
  const [guideOpen, setGuideOpen] = useState(false)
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
  const [referenceReady, setReferenceReady] = useState(false)
  const [iepText, setIepText] = useState('')
  const [planSemester2, setPlanSemester2] = useState('')
  const [planPeriod11_2, setPlanPeriod11_2] = useState('')
  const [refSaved, setRefSaved] = useState(false)
  const [refEditing, setRefEditing] = useState(true)

  // 12개 영역 기능 특성 체크리스트 (접이식 + 저장/수정 상태)
  const [checklistOpen, setChecklistOpen] = useState(false)
  const [checklist, setChecklist] = useState<Record<string, string[]>>({})
  const [checklistNotes, setChecklistNotes] = useState<Record<string, string>>({})
  const [checklistSaved, setChecklistSaved] = useState(false)
  const [checklistEditing, setChecklistEditing] = useState(true)
  const [styleIdxMap, setStyleIdxMap] = useState<Record<string, number>>({})
  const [extracting, setExtracting] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [importingChecklist, setImportingChecklist] = useState(false)

  // 연계 과목 ↔ 평가 역량 1:1 매칭 쌍
  const [selectedPairs, setSelectedPairs] = useState<{ subject: string; competency: string }[]>([
    { subject: '과학', competency: '지식정보처리역량' },
  ])

  // 2페이지: 관찰 근거 + 11-2월/2학기 평가
  const [activePairIdx, setActivePairIdx] = useState(0)
  const activePair = selectedPairs[activePairIdx] || selectedPairs[0] || { subject: '과학', competency: '지식정보처리역량' }
  const activeSubject = activePair.subject
  const activeCompetency = activePair.competency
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
  const [evalSavedMap, setEvalSavedMap] = useState<Record<string, boolean>>({})
  const [evalEditingMap, setEvalEditingMap] = useState<Record<string, boolean>>({})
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
    apiRequest<{ students?: string[] }>(`class-workspace?classroom=${encodeURIComponent(classroom)}`)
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
    async (cls: string, code: string, signal: AbortSignal) => {
      if (!cls || !/^\d{4}$/.test(code)) return
      setReferenceReady(false)
      setLearningText('')
      setIepText('')
      setPlanSemester2('')
      setPlanPeriod11_2('')
      setChecklist({})
      setChecklistNotes({})
      setRefSaved(false)
      setRefEditing(true)
      setChecklistSaved(false)
      setChecklistEditing(true)
      setObservations([])
      setEvalDrafts({})
      setEvalSavedMap({})
      setEvalEditingMap({})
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
        if (signal.aborted) return
        const p = profRes.profile
        if (p) {
          if (typeof p.grade_label === 'string' && p.grade_label) setGradeLabel(p.grade_label)
          setLearningText(String(p.learning_text || ''))
          setIepText(String(p.iep_text || ''))
          setPlanSemester2(String(p.plan_semester2 || ''))
          setPlanPeriod11_2(String(p.plan_period_11_2 || ''))
          const loadedChecklist = (p.checklist as Record<string, string[]>) || {}
          const loadedNotes = (p.checklist_notes as Record<string, string>) || {}
          setChecklist(loadedChecklist)
          setChecklistNotes(loadedNotes)
          const hasRef = Boolean(p.learning_text || p.iep_text || p.plan_semester2 || p.plan_period_11_2)
          const hasChk = Object.values(loadedChecklist).some(v => Array.isArray(v) && v.length > 0)
          setRefSaved(hasRef)
          setRefEditing(!hasRef)
          setChecklistSaved(hasChk)
          setChecklistEditing(!hasChk)
          if (hasChk) setChecklistOpen(true)

          const subs =
            Array.isArray(p.selected_subjects) && p.selected_subjects.length > 0
              ? (p.selected_subjects as string[])
              : ['과학']
          const comps =
            Array.isArray(p.selected_competencies) && p.selected_competencies.length > 0
              ? (p.selected_competencies as string[])
              : ['지식정보처리역량']
          const usedSub = new Set<string>()
          const usedComp = new Set<string>()
          const loadedPairs: { subject: string; competency: string }[] = []
          const len = Math.min(subs.length, comps.length)
          for (let i = 0; i < len; i++) {
            const s = subs[i]
            const c = comps[i] === '협력적의사소통역량' ? '협력적소통역량' : comps[i]
            if (s && c && !usedSub.has(s) && !usedComp.has(c)) {
              usedSub.add(s)
              usedComp.add(c)
              loadedPairs.push({ subject: s, competency: c })
            }
          }
          setSelectedPairs(loadedPairs.length > 0 ? loadedPairs : [{ subject: '과학', competency: '지식정보처리역량' }])
          setActivePairIdx(0)
        }
        setObservations(obsRes.observations || [])
        const draftMap: Record<string, string> = {}
        const savedMap: Record<string, boolean> = {}
        const editingMap: Record<string, boolean> = {}
        for (const r of evalRes.results || []) {
          const k = `${r.subject}||${r.competency}||${r.eval_type}`
          draftMap[k] = r.text
          savedMap[k] = Boolean(r.text)
          editingMap[k] = !r.text
        }
        setEvalDrafts(draftMap)
        setEvalSavedMap(savedMap)
        setEvalEditingMap(editingMap)
      } catch {
        if (!signal.aborted) showToast('학생 저장 자료를 불러오는 중 오류가 발생했습니다.')
      } finally {
        if (!signal.aborted) setReferenceReady(true)
      }
    },
    [showToast]
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadStudentWorkspace(classroom, studentCode, controller.signal)
    return () => controller.abort()
  }, [classroom, studentCode, loadStudentWorkspace])

  const filledDomainCount = useMemo(
    () => domains.filter(d => (checklist[d.key] || []).length > 0).length,
    [domains, checklist]
  )

  const handleToggleOption = (domKey: string, domLabel: string, opt: string, domIdx: number) => {
    if (!checklistEditing) return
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
          const idx = styleIdxMap[k] ?? (domIdx % 3)
          updated[k] = buildChecklistDomainNote(k, domObj?.label || k, nextMap[k] || [], idx)
        }
        return updated
      })
      return nextMap
    })
  }

  const handleCycleStyle = (domKey: string, domLabel: string, domIdx: number) => {
    const nextIdx = ((styleIdxMap[domKey] ?? (domIdx % 3)) + 1) % 3
    setStyleIdxMap(prev => ({ ...prev, [domKey]: nextIdx }))
    setChecklistNotes(prev => ({
      ...prev,
      [domKey]: buildChecklistDomainNote(domKey, domLabel, checklist[domKey] || [], nextIdx),
    }))
  }

  const handleFillUncheckedUnknown = () => {
    if (!checklistEditing) return
    const nextChecklist = { ...checklist }
    const nextNotes = { ...checklistNotes }
    domains.forEach((d, idx) => {
      if (!nextChecklist[d.key] || nextChecklist[d.key].length === 0) {
        nextChecklist[d.key] = ['미확인']
        nextNotes[d.key] = buildChecklistDomainNote(d.key, d.label, ['미확인'], idx % 3)
      }
    })
    setChecklist(nextChecklist)
    setChecklistNotes(nextNotes)
    showToast("미선택 영역을 '미확인'으로 일괄 정리했습니다.")
  }

  const handleImportFromCurriculum = async () => {
    if (!classroom || !/^\d{4}$/.test(studentCode)) {
      showToast('먼저 학급과 4자리 학생코드를 선택해 주세요.')
      return
    }
    setImportingChecklist(true)
    try {
      const res = await apiRequest<{
        found: boolean
        configured?: boolean
        checklist?: Record<string, string[]>
        checklist_notes?: Record<string, string>
        message?: string
      }>(
        `eval-helper-2026/import-curriculum-checklist?year=2026&classroom=${encodeURIComponent(classroom)}&code=${encodeURIComponent(studentCode)}`
      )
      if (!res.found) {
        showToast(res.message || '교과 평가 도우미에 작성된 기능 특성 체크리스트가 없습니다.')
        return
      }
      const importedChecklist = res.checklist || {}
      const importedNotes = res.checklist_notes || {}
      setChecklist(importedChecklist)
      setChecklistNotes(importedNotes)
      setChecklistOpen(true)
      setChecklistEditing(true)
      const count = domains.filter(d => (importedChecklist[d.key] || []).length > 0).length
      showToast(`교과 평가 도우미에서 기능 특성 체크리스트(${count}개 영역)를 가져왔습니다. 확인 후 저장해 주세요.`)
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : '교과 평가 도우미에서 가져오는 중 오류가 발생했습니다.')
    } finally {
      setImportingChecklist(false)
    }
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
      domains.forEach((d, idx) => {
        if ((nextChecklist[d.key] || []).length > 0) {
          nextNotes[d.key] = buildChecklistDomainNote(d.key, d.label, nextChecklist[d.key], styleIdxMap[d.key] ?? (idx % 3))
        }
      })
      setChecklist(nextChecklist)
      setChecklistNotes(nextNotes)
      setChecklistOpen(true)
      setChecklistEditing(true)
      showToast('기존 자료에서 수행단서를 추출하여 기능 특성 체크리스트에 반영했습니다.')
    } catch {
      showToast('수행단서 추출 중 오류가 발생했습니다.')
    } finally {
      setExtracting(false)
    }
  }

  const handleSaveProfile = async (target: 'ref' | 'checklist' = 'ref') => {
    if (!classroom || !/^\d{4}$/.test(studentCode)) {
      showToast('먼저 학급과 4자리 학생코드를 선택해 주세요.')
      return
    }
    setSavingProfile(true)
    try {
      await apiRequest<{ ok: boolean; profile: { updated_at?: string } }>('eval-helper-2026/profile', {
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
        selected_subjects: selectedPairs.map(p => p.subject),
        selected_competencies: selectedPairs.map(p => p.competency),
      })
      if (target === 'ref') {
        setRefSaved(true)
        setRefEditing(false)
        showToast(`학생 ${studentCode}의 참고자료·IEP 계획을 저장했습니다.`)
      } else {
        setChecklistSaved(true)
        setChecklistEditing(false)
        showToast(`학생 ${studentCode}의 기능 특성 체크리스트를 저장했습니다.`)
      }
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
    if (selectedPairs.length === 0) {
      showToast('연계 과목과 평가 역량 1:1 매칭을 1개 이상 추가해 주세요.')
      return
    }
    if (activePairIdx >= selectedPairs.length) setActivePairIdx(0)
    setStepPage(2)
  }

  const handleAddPair = () => {
    const usedSubs = new Set(selectedPairs.map(p => p.subject))
    const usedComps = new Set(selectedPairs.map(p => p.competency))
    const nextSub = allSubjects.find(s => !usedSubs.has(s))
    const nextComp = allCompetencies.find(c => !usedComps.has(c))
    if (!nextSub || !nextComp) {
      showToast('더 이상 1:1로 매칭할 수 있는 남은 과목 또는 평가 역량이 없습니다.')
      return
    }
    setSelectedPairs(prev => [...prev, { subject: nextSub, competency: nextComp }])
  }

  const handleUpdatePair = (idx: number, field: 'subject' | 'competency', value: string) => {
    setSelectedPairs(prev => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)))
  }

  const handleRemovePair = (idx: number) => {
    setSelectedPairs(prev => {
      const next = prev.filter((_, i) => i !== idx)
      if (activePairIdx >= next.length) setActivePairIdx(Math.max(0, next.length - 1))
      return next
    })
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
        setEvalEditingMap(prev => ({ ...prev, [key]: true }))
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
      setEvalSavedMap(prev => ({ ...prev, [key]: true }))
      setEvalEditingMap(prev => ({ ...prev, [key]: false }))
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
      showToast('기재요령 검사 중 오류가 발생했습니다.')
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            zIndex: 9999,
            background: '#0f172a',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 8,
            fontSize: '0.86rem',
            fontWeight: 600,
          }}
        >
          {toast}
        </div>
      )}

      {/* 상단 2페이지 스텝 네비게이션 + 사용방법 안내 버튼 (교과 평가 도우미 동일 규격) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 14px',
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setStepPage(1)}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: stepPage === 1 ? '2px solid #2563eb' : '1px solid #cbd5e1',
              background: stepPage === 1 ? '#2563eb' : '#f8fafc',
              color: stepPage === 1 ? '#fff' : '#334155',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            1페이지 · 학생·참고자료·과목/역량 준비
          </button>
          <span style={{ color: '#94a3b8', fontWeight: 700 }}>→</span>
          <button
            type="button"
            onClick={handleGoPage2}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: stepPage === 2 ? '2px solid #2563eb' : '1px solid #cbd5e1',
              background: stepPage === 2 ? '#2563eb' : '#f8fafc',
              color: stepPage === 2 ? '#fff' : '#334155',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            2페이지 · 관찰 근거 · AI IEP 평가 ({observations.length}건)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen(v => !v)}
          style={{
            padding: '7px 12px',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            background: guideOpen ? '#eff6ff' : '#fff',
            color: '#1e40af',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
          }}
        >
          📖 사용방법 안내 {guideOpen ? '▲' : '▼'}
        </button>
      </div>

      {/* 사용방법 안내 (접이식) */}
      {guideOpen && (
        <div
          style={{
            padding: '14px 16px',
            background: '#f8fafc',
            border: '1px solid #bfdbfe',
            borderRadius: 10,
            fontSize: '0.84rem',
            color: '#1e293b',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 10,
          }}
        >
          <div>
            <strong>① 학생·학년 선택 (1페이지)</strong>
            <div style={{ color: '#475569', marginTop: 2 }}>담당 학급과 4자리 학생코드를 고르면 기존 저장 자료가 자동으로 불러와집니다.</div>
          </div>
          <div>
            <strong>② 참고자료·체크리스트 (1페이지)</strong>
            <div style={{ color: '#475569', marginTop: 2 }}>이해자료·기존 IEP 계획을 붙여넣거나 교과 평가 도우미의 체크리스트를 가져올 수 있습니다.</div>
          </div>
          <div>
            <strong>③ 관찰 근거 작성 (2페이지)</strong>
            <div style={{ color: '#475569', marginTop: 2 }}>과목·역량별로 11-2월 및 8-10월 관찰 근거를 기록하고 저장합니다.</div>
          </div>
          <div>
            <strong>④ AI 초안 · 나이스 복사 (2페이지)</strong>
            <div style={{ color: '#475569', marginTop: 2 }}>11-2월 평가와 2학기 평가 AI 초안을 생성·검사한 뒤 나이스에 복사 붙여넣기 합니다.</div>
          </div>
        </div>
      )}

      {/* ===================== 1페이지 ===================== */}
      {stepPage === 1 && (
        <>
          {/* 1단계: 학년 · 학기 · 학급 · 학생 */}
          <section className="card" style={{ padding: 16 }}>
            <h2 style={{ fontSize: '0.96rem', fontWeight: 800, marginBottom: 12 }}>
              1단계. 학년 · 학생 선택
              <HelpTip text="학급과 4자리 학생코드를 선택하면 해당 학생의 저장된 참고자료, 기능 특성 체크리스트, 관찰 근거가 불러와집니다." />
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>
                  학년 <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <select
                  value={gradeLabel}
                  disabled={isClassAccountLocked}
                  onChange={e => setGradeLabel(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: isClassAccountLocked ? '#f1f5f9' : '#fff',
                    fontWeight: 600,
                  }}
                >
                  {GRADE_OPTIONS.map(g => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>학기</label>
                <input
                  value="2026학년도 2학기"
                  readOnly
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: '#f1f5f9',
                    fontWeight: 600,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>
                  학급
                  <HelpTip text="로그인한 교사의 담당 학급을 선택합니다." />
                </label>
                <select
                  value={classroom}
                  disabled={isClassAccountLocked}
                  onChange={e => onClassroomChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: isClassAccountLocked ? '#f1f5f9' : '#fff',
                    fontWeight: 600,
                  }}
                >
                  {classes.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
                  학생코드
                  <HelpTip text="개인정보 보호를 위해 실명 대신 4자리 학생코드만 사용합니다." />
                </label>
                {students.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {students.map(s => {
                      const active = studentCode === s
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setStudentCode(s)}
                          style={{
                            padding: '7px 14px',
                            borderRadius: 8,
                            border: active ? '1px solid #1d4ed8' : '1px solid #cbd5e1',
                            background: active ? '#1d4ed8' : '#fff',
                            color: active ? '#fff' : '#1e293b',
                            fontWeight: 700,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                          }}
                        >
                          학생 {s}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <input
                    type="text"
                    placeholder="4자리 코드"
                    maxLength={4}
                    value={customCode}
                    onChange={e => {
                      const v = e.target.value.replace(/\D/g, '').slice(0, 4)
                      setCustomCode(v)
                      if (v.length === 4) setStudentCode(v)
                    }}
                    style={{
                      width: '100%',
                      maxWidth: 200,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      boxSizing: 'border-box',
                    }}
                  />
                )}
              </div>
            </div>
          </section>

          {/* 2단계: 학생 참고자료 및 기존 IEP 계획 + 기능 특성 체크리스트 */}
          <section className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <h2 style={{ fontSize: '0.96rem', fontWeight: 800, margin: 0 }}>
                2단계. 학생 참고자료 및 기존 IEP 계획 (기존 자료 활용)
                <HelpTip text="기존 학생 이해자료와 IEP 평가·계획 문장을 붙여넣어 활용하거나, 아래 버튼으로 바로 기능 특성 체크리스트를 작성할 수 있습니다." />
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {refSaved && !refEditing && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#059669' }}>✓ 저장됨</span>
                )}
                {refEditing ? (
                  <button
                    type="button"
                    onClick={() => handleSaveProfile('ref')}
                    disabled={savingProfile}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#2563eb',
                      color: '#fff',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {savingProfile ? '저장 중...' : '저장'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRefEditing(true)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 8,
                      border: '1px solid #2563eb',
                      background: '#fff',
                      color: '#2563eb',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    수정
                  </button>
                )}
              </div>
            </div>

            {/* 2행 2열 그리드: 학생 참고자료 및 기존 IEP 계획 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4 }}>
                  학생정보 및 이해자료 붙여넣기 (학습·생활면)
                  <HelpTip text="2026 학생정보 및 이해자료의 학습면·생활면 내용을 붙여넣으세요. 실명·진단명 등 민감정보는 제외해 주세요." />
                </label>
                {referenceReady && refEditing && /^\d{4}$/.test(studentCode) && (
                  <PbstClipboardImport
                    key={classroom + ':' + studentCode}
                    studentCode={studentCode}
                    currentText={learningText}
                    onImport={setLearningText}
                  />
                )}
                <AutoGrowTextarea
                  minHeight={110}
                  readOnly={!refEditing}
                  value={learningText}
                  onChange={e => setLearningText(e.target.value)}
                  placeholder="2026 학생정보 및 이해자료(학습·생활면) 내용을 붙여넣으세요."
                  style={{
                    width: '100%',
                    padding: 8,
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: refEditing ? '#fff' : '#f8fafc',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4 }}>
                  기존 IEP 평가문장 붙여넣기 (8-10월 평가 등)
                  <HelpTip text="기존에 작성한 IEP 평가 문장(8-10월 평가 등)을 붙여넣으세요." />
                </label>
                <AutoGrowTextarea
                  minHeight={110}
                  readOnly={!refEditing}
                  value={iepText}
                  onChange={e => setIepText(e.target.value)}
                  placeholder="기존에 작성한 IEP 평가 문장(8-10월 평가 등)을 붙여넣으세요."
                  style={{
                    width: '100%',
                    padding: 8,
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: refEditing ? '#fff' : '#f8fafc',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4, color: '#1d4ed8' }}>
                  2학기 IEP 계획 붙여넣기 (이미 작성한 문서)
                </label>
                <AutoGrowTextarea
                  minHeight={110}
                  readOnly={!refEditing}
                  value={planSemester2}
                  onChange={e => setPlanSemester2(e.target.value)}
                  placeholder="이미 작성한 2학기 IEP 계획(학기 현행수준, 2학기 목표 등)을 복사해 붙여넣으세요."
                  style={{
                    width: '100%',
                    padding: 8,
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: refEditing ? '#fff' : '#f8fafc',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 4, color: '#1d4ed8' }}>
                  11-2월 IEP 계획 붙여넣기 (이미 작성한 문서)
                </label>
                <AutoGrowTextarea
                  minHeight={110}
                  readOnly={!refEditing}
                  value={planPeriod11_2}
                  onChange={e => setPlanPeriod11_2(e.target.value)}
                  placeholder="이미 작성한 11-2월 IEP 계획(목표, 내용, 방법, 평가 계획 등)을 복사해 붙여넣으세요."
                  style={{
                    width: '100%',
                    padding: 8,
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: refEditing ? '#fff' : '#f8fafc',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* 아래쪽 액션 버튼 2개 (교과 평가 도우미 동일 규격) */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setChecklistOpen(v => !v)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: '1px solid #2563eb',
                  background: checklistOpen ? '#eff6ff' : '#fff',
                  color: '#1d4ed8',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                기존자료 없이 바로 기능 특성 체크리스트 작성
                <HelpTip text="이해자료나 IEP 문장이 없어도 아래 12개 영역 체크리스트에서 버튼을 눌러 학생의 기능 특성을 바로 작성할 수 있습니다." />
              </button>
              <button
                type="button"
                onClick={handleExtractClues}
                disabled={extracting}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: '1px solid #0284c7',
                  background: '#0284c7',
                  color: '#fff',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: extracting ? 'not-allowed' : 'pointer',
                }}
              >
                {extracting ? '추출 중...' : '기존 자료로 수행단서 추출'}
                <HelpTip text="붙여넣은 이해자료와 IEP 계획을 분석해 체크리스트 추천 항목을 뽑아줍니다." />
              </button>
            </div>

            {/* 버튼 클릭 시 아래쪽에 표시되는 기능 특성 체크리스트 + 영역별 문장 입력칸 */}
            {checklistOpen && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                      기능 특성 체크리스트 ({filledDomainCount}/{domains.length}개 영역 작성됨)
                      <HelpTip text="12개 영역에서 학생에게 해당하는 항목을 고르면 아래 입력칸에 특성 문장이 자동 생성됩니다. 선택한 항목과 연관된 특성은 푸른색으로 추천되고, 동시에 해당할 수 없는 특성은 붉은색으로 표시됩니다." />
                    </div>
                    <span style={{ fontSize: '0.73rem', color: '#1d4ed8', background: '#eff6ff', border: '1px dashed #2563eb', padding: '1px 7px', borderRadius: 999, fontWeight: 600 }}>
                      푸른색: 연관 추천
                    </span>
                    <span style={{ fontSize: '0.73rem', color: '#b91c1c', background: '#fef2f2', border: '1px solid #fca5a5', padding: '1px 7px', borderRadius: 999, fontWeight: 600 }}>
                      붉은색: 동시 해당 불가
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={importingChecklist}
                      onClick={handleImportFromCurriculum}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: '1px solid #2563eb',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: importingChecklist ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {importingChecklist ? '불러오는 중...' : '📥 교과 평가 도우미에서 가져오기'}
                    </button>
                    <button
                      type="button"
                      disabled={!checklistEditing}
                      onClick={handleFillUncheckedUnknown}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        color: checklistEditing ? '#475569' : '#94a3b8',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: checklistEditing ? 'pointer' : 'not-allowed',
                      }}
                    >
                      미선택 영역 &apos;미확인&apos; 일괄 채우기
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 10 }}>
                  {domains.map((dom, domIdx) => {
                    const picked = checklist[dom.key] || []
                    return (
                      <div
                        key={dom.key}
                        style={{
                          padding: 10,
                          border: picked.length > 0 ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                          borderRadius: 8,
                          background: '#f8fafc',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                            {dom.label}
                            {picked.length > 0 && <span style={{ marginLeft: 6, color: '#059669', fontWeight: 800 }}>✓</span>}
                          </div>
                          {picked.length > 0 && checklistEditing && (
                            <button
                              type="button"
                              onClick={() => handleCycleStyle(dom.key, dom.label, domIdx)}
                              title="같은 선택 항목을 다른 문장 스타일로 바꿔 봅니다"
                              style={{
                                padding: '2px 7px',
                                borderRadius: 6,
                                border: '1px solid #cbd5e1',
                                background: '#fff',
                                color: '#475569',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              다른 표현 ↻
                            </button>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
                          {dom.options.map(opt => {
                            const active = picked.includes(opt)
                            const conflictReason = getConflictingSelection(dom.key, opt, checklist)
                            const conflicting = conflictReason !== null
                            const recReason = getRecommendedBySelection(dom.key, opt, checklist)
                            const isRec = !active && !conflicting && recReason !== null
                            const disabled = !checklistEditing || conflicting
                            const tip = conflicting
                              ? `'${conflictReason}' 항목과 동시에 해당할 수 없습니다.`
                              : recReason
                                ? `'${recReason}' 특성과 연관되어 추천됩니다.`
                                : undefined
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={disabled}
                                title={tip}
                                onClick={() => handleToggleOption(dom.key, dom.label, opt, domIdx)}
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: 999,
                                  fontSize: '0.75rem',
                                  fontWeight: active ? 700 : isRec ? 600 : 500,
                                  border: active
                                    ? '1px solid #2563eb'
                                    : conflicting
                                      ? '1px solid #fca5a5'
                                      : isRec
                                        ? '1px dashed #2563eb'
                                        : '1px solid #cbd5e1',
                                  background: active
                                    ? '#2563eb'
                                    : conflicting
                                      ? '#fef2f2'
                                      : isRec
                                        ? '#eff6ff'
                                        : '#fff',
                                  color: active
                                    ? '#fff'
                                    : conflicting
                                      ? '#b91c1c'
                                      : isRec
                                        ? '#1d4ed8'
                                        : '#334155',
                                  opacity: conflicting ? 0.72 : !checklistEditing ? 0.78 : 1,
                                  textDecoration: conflicting ? 'line-through' : 'none',
                                  cursor: disabled ? 'not-allowed' : 'pointer',
                                }}
                              >
                                {opt}
                              </button>
                            )
                          })}
                        </div>
                        <AutoGrowTextarea
                          readOnly={!checklistEditing}
                          value={checklistNotes[dom.key] || ''}
                          onChange={e => setChecklistNotes(prev => ({ ...prev, [dom.key]: e.target.value }))}
                          placeholder="위 버튼을 누르면 특성 문장이 나타나며 직접 수정할 수 있습니다."
                          style={{
                            width: '100%',
                            padding: '6px 8px',
                            borderRadius: 6,
                            border: '1px solid #cbd5e1',
                            background: checklistEditing ? '#fff' : '#f1f5f9',
                            fontSize: '0.8rem',
                            lineHeight: 1.45,
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>
                    )
                  })}
                </div>

                <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  {checklistSaved && !checklistEditing ? (
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#059669' }}>
                      ✓ 저장됨 — 나중에 다시 들어와도 이어서 수정할 수 있습니다.
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      작성 중인 내용을 저장해 두면 나중에 다시 들어와 이어서 작성할 수 있습니다.
                    </span>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    {checklistEditing ? (
                      <button
                        type="button"
                        disabled={savingProfile}
                        onClick={() => handleSaveProfile('checklist')}
                        style={{
                          padding: '8px 18px',
                          borderRadius: 8,
                          border: 'none',
                          background: '#2563eb',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '0.84rem',
                          cursor: savingProfile ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {savingProfile ? '저장 중...' : '저장'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setChecklistEditing(true)}
                        style={{
                          padding: '8px 18px',
                          borderRadius: 8,
                          border: '1px solid #2563eb',
                          background: '#fff',
                          color: '#2563eb',
                          fontWeight: 700,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        수정
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 연계 과목 ↔ 평가 역량 1:1 매칭 + 다음 페이지 이동 */}
          <section className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ fontSize: '0.96rem', fontWeight: 800, margin: 0 }}>
                  연계 과목 · 평가 역량 1:1 매칭 ({selectedPairs.length}쌍)
                  <HelpTip text="연계 과목과 평가 역량은 1:1로만 매칭됩니다. 이미 선택한 과목이나 역량은 다른 쌍에서 중복 선택할 수 없습니다." />
                </h2>
                <button
                  type="button"
                  onClick={handleAddPair}
                  disabled={selectedPairs.length >= Math.min(allSubjects.length, allCompetencies.length)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 8,
                    border: '1px solid #2563eb',
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: selectedPairs.length >= Math.min(allSubjects.length, allCompetencies.length) ? 'not-allowed' : 'pointer',
                    opacity: selectedPairs.length >= Math.min(allSubjects.length, allCompetencies.length) ? 0.5 : 1,
                  }}
                >
                  + 과목·역량 쌍 추가
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selectedPairs.map((pair, idx) => {
                  const otherSubs = new Set(selectedPairs.filter((_, i) => i !== idx).map(p => p.subject))
                  const otherComps = new Set(selectedPairs.filter((_, i) => i !== idx).map(p => p.competency))
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#f8fafc',
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#475569', minWidth: 24 }}>#{idx + 1}</span>
                      <select
                        value={pair.subject}
                        onChange={e => handleUpdatePair(idx, 'subject', e.target.value)}
                        style={{
                          flex: '1 1 180px',
                          padding: '7px 10px',
                          borderRadius: 8,
                          border: '1px solid #93c5fd',
                          background: '#fff',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                        }}
                      >
                        {allSubjects.map(subj => (
                          <option key={subj} value={subj} disabled={otherSubs.has(subj)}>
                            {subj}{otherSubs.has(subj) ? ' (매칭됨)' : ''}
                          </option>
                        ))}
                      </select>
                      <span style={{ fontWeight: 800, color: '#64748b' }}>↔</span>
                      <select
                        value={pair.competency}
                        onChange={e => handleUpdatePair(idx, 'competency', e.target.value)}
                        style={{
                          flex: '1 1 200px',
                          padding: '7px 10px',
                          borderRadius: 8,
                          border: '1px solid #6ee7b7',
                          background: '#fff',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                        }}
                      >
                        {allCompetencies.map(comp => (
                          <option key={comp} value={comp} disabled={otherComps.has(comp)}>
                            {comp}{otherComps.has(comp) ? ' (매칭됨)' : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemovePair(idx)}
                        disabled={selectedPairs.length <= 1}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid #fecaca',
                          background: '#fef2f2',
                          color: selectedPairs.length <= 1 ? '#cbd5e1' : '#b91c1c',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: selectedPairs.length <= 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        삭제
                      </button>
                    </div>
                  )
                })}
              </div>

              <div style={{ marginTop: 4, display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={handleGoPage2}
                  disabled={!classroom || !/^\d{4}$/.test(studentCode) || selectedPairs.length === 0}
                  style={{
                    padding: '10px 22px',
                    borderRadius: 10,
                    border: 'none',
                    background:
                      classroom && /^\d{4}$/.test(studentCode) && selectedPairs.length > 0
                        ? '#2563eb'
                        : '#94a3b8',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                    cursor:
                      classroom && /^\d{4}$/.test(studentCode) && selectedPairs.length > 0
                        ? 'pointer'
                        : 'not-allowed',
                  }}
                >
                  다음 페이지: 관찰 근거 · AI IEP 평가 작성 →
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* ===================== 2페이지: 관찰 근거 · AI IEP 평가 ===================== */}
      {stepPage === 2 && (
        <section className="card" style={{ padding: 16 }}>
          {/* 상단 요약 + 이전 버튼 */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#1e293b' }}>
              {gradeLabel} · {classroom} · 학생 {studentCode || '-'} (2학기)
              <span style={{ marginLeft: 10, color: '#059669' }}>
                전체 관찰 근거 {observations.length}건 · 현재 [{activeSubject}][{shortComp(activeCompetency)}] {currentPairObs.length}건
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStepPage(1)}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                background: '#fff',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ← 이전 (학생·과목 설정)
            </button>
          </div>

          {/* 1:1 매칭 과목·역량 탭 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, borderBottom: '1px solid #e2e8f0', paddingBottom: 10, marginBottom: 14 }}>
            {selectedPairs.map((pair, idx) => {
              const cnt = observations.filter(o => o.subject === pair.subject && o.competency === pair.competency).length
              const isAct = idx === activePairIdx
              return (
                <button
                  key={`${pair.subject}::${pair.competency}`}
                  type="button"
                  onClick={() => setActivePairIdx(idx)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 8,
                    border: isAct ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    background: isAct ? '#2563eb' : '#fff',
                    color: isAct ? '#fff' : '#1e293b',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                  }}
                >
                  [{pair.subject} · {shortComp(pair.competency)}] ({cnt})
                </button>
              )
            })}
          </div>

          {/* 관찰 근거 작성 */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <h2 style={{ fontSize: '0.96rem', fontWeight: 800, margin: 0 }}>
                [{activeSubject}][{shortComp(activeCompetency)}] 관찰 근거 작성 (총 {currentPairObs.length}건 · 11-2월 {obs11_2.length}건 / 8-10월 {obs8_10.length}건)
                <HelpTip text="실제 수업에서 관찰한 활동 상황, 학생 반응, 촉구 수준을 구체적으로 입력해 저장하세요." />
              </h2>
              <button
                type="button"
                onClick={handleLoadObsExamples}
                disabled={loadingExamples}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid #2563eb',
                  background: '#eff6ff',
                  color: '#1d4ed8',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: loadingExamples ? 'not-allowed' : 'pointer',
                }}
              >
                {loadingExamples ? '예시 생성 중...' : '✨ 학생 특성 기반 관찰 예시 제안'}
              </button>
            </div>

            {obsExamples.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 6, marginBottom: 10 }}>
                {obsExamples.map((ex, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setObsText(ex)}
                    style={{
                      textAlign: 'left',
                      padding: '7px 9px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      cursor: 'pointer',
                      fontSize: '0.79rem',
                      color: '#1e293b',
                      lineHeight: 1.35,
                    }}
                  >
                    + {ex}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 8 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>관찰 시기</label>
                <select
                  value={obsPeriod}
                  onChange={e => setObsPeriod(e.target.value as '11-2월' | '8-10월')}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                >
                  <option value="11-2월">11-2월</option>
                  <option value="8-10월">8-10월</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>관찰일</label>
                <input
                  type="date"
                  value={obsDate}
                  max={todayKst}
                  onChange={e => setObsDate(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.84rem', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>촉구 수준</label>
                <select
                  value={obsPrompt}
                  onChange={e => setObsPrompt(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                >
                  {PROMPT_LEVELS.map(pl => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <AutoGrowTextarea
              minHeight={76}
              value={obsText}
              onChange={e => setObsText(e.target.value)}
              placeholder="누가기록을 입력하듯 실제 관찰한 활동 상황, 학생 반응, 의사소통 방식, 촉구 수준을 구체적으로 작성하세요."
              style={{
                width: '100%',
                padding: 8,
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                lineHeight: 1.5,
                background: '#fff',
                boxSizing: 'border-box',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <button
                type="button"
                disabled={savingObs || !obsText.trim()}
                onClick={handleSaveObservation}
                style={{
                  padding: '8px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: obsText.trim() ? '#059669' : '#94a3b8',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '0.83rem',
                  cursor: obsText.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                {savingObs ? '저장 중...' : '✓ 실제 수행 확인 후 저장'}
              </button>
            </div>

            {currentPairObs.length > 0 && (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
                {currentPairObs.map(o => (
                  <div
                    key={o.obs_id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 6,
                      background: '#f8fafc',
                      fontSize: '0.82rem',
                    }}
                  >
                    <div>
                      <strong style={{ color: '#1e40af', marginRight: 8 }}>
                        [{o.period}] {o.observed_date}
                      </strong>
                      {o.prompt_level && <span style={{ color: '#475569', marginRight: 6 }}>({o.prompt_level})</span>}
                      <span>{o.observation}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => handleCopy(o.observation, '관찰 근거를')}
                        style={{ padding: '2px 6px', fontSize: '0.74rem', borderRadius: 4, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                      >
                        복사
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteObservation(o.obs_id)}
                        style={{ padding: '2px 6px', fontSize: '0.74rem', borderRadius: 4, border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', cursor: 'pointer' }}
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI 11-2월 평가 & 2학기 평가 생성 영역 */}
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '2px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
            {[
              {
                type: '11-2월' as const,
                key: key11_2,
                title: `[${activeSubject}][${shortComp(activeCompetency)}] 11-2월 평가 (${obs11_2.length}건 기반)`,
              },
              {
                type: '2학기' as const,
                key: keySem2,
                title: `[${activeSubject}][${shortComp(activeCompetency)}] 2학기 평가 (${currentPairObs.length}건 기반)`,
              },
            ].map(card => {
              const val = evalDrafts[card.key] || ''
              const neis = neisMap[card.key]
              const isSaved = Boolean(evalSavedMap[card.key])
              const isEditing = evalEditingMap[card.key] !== false
              return (
                <div key={card.type} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, background: '#fff', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3 style={{ fontSize: '0.94rem', fontWeight: 800, margin: 0 }}>{card.title}</h3>
                    <button
                      type="button"
                      disabled={generatingKey === card.key}
                      onClick={() => handleGenerateEval(card.type)}
                      style={{
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: 'none',
                        background: '#7c3aed',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: generatingKey === card.key ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {generatingKey === card.key ? '생성 중...' : `✨ AI ${card.type} 초안 생성`}
                    </button>
                  </div>

                  <AutoGrowTextarea
                    minHeight={120}
                    readOnly={!isEditing}
                    value={val}
                    onChange={e => setEvalDrafts(prev => ({ ...prev, [card.key]: e.target.value }))}
                    placeholder={`${card.title} 문장이 여기에 생성됩니다. 관찰 근거와 대조하여 직접 수정한 뒤 저장·복사하세요.`}
                    style={{
                      width: '100%',
                      padding: 10,
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: isEditing ? '#fff' : '#f8fafc',
                      fontSize: '0.88rem',
                      lineHeight: 1.55,
                      boxSizing: 'border-box',
                    }}
                  />

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                      <strong>{utf8Bytes(val)}Byte</strong> ({val.length}자)
                      {isSaved && !isEditing && (
                        <span style={{ marginLeft: 8, color: '#059669', fontWeight: 700 }}>✓ 저장됨</span>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleCheckNeis(card.type)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: '1px solid #0284c7',
                          background: '#f0f9ff',
                          color: '#0369a1',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                        }}
                      >
                        기재요령 검사
                      </button>
                      {isEditing ? (
                        <button
                          type="button"
                          disabled={savingEvalKey === card.key || !val.trim()}
                          onClick={() => handleSaveEval(card.type)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background: val.trim() ? '#2563eb' : '#94a3b8',
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            cursor: val.trim() ? 'pointer' : 'not-allowed',
                          }}
                        >
                          {savingEvalKey === card.key ? '저장 중...' : '저장'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEvalEditingMap(prev => ({ ...prev, [card.key]: true }))}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            border: '1px solid #2563eb',
                            background: '#fff',
                            color: '#2563eb',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          수정
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!val.trim()}
                        onClick={() => handleCopy(val, `${card.title} 문장을`)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 8,
                          border: 'none',
                          background: val.trim() ? '#059669' : '#94a3b8',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          cursor: val.trim() ? 'pointer' : 'not-allowed',
                        }}
                      >
                        📋 나이스 복사
                      </button>
                    </div>
                  </div>

                  {neis && (
                    <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>{neis.byte_guide}</div>
                      {neis.issues.length === 0 ? (
                        <div style={{ color: '#047857', fontWeight: 700 }}>✓ 특이 지적 사항 없음</div>
                      ) : (
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {neis.issues.map((iss, i) => (
                            <li key={i} style={{ color: iss.level === 'error' ? '#dc2626' : '#b45309' }}>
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
        </section>
      )}
    </div>
  )
}
