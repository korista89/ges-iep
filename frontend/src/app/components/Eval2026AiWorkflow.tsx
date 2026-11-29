'use client'

import React, { useState } from 'react'
import { ApiError, apiRequest } from '../lib/api'
import { EVAL2026_CHECKLIST_DOMAINS } from './doc'

export type ObsGroup = { group: string; items: string[] }

export type ObsExamplesResponse = {
  mode: string
  period_8_10: ObsGroup[]
  period_11_2: ObsGroup[]
}

export type AiEvalDraftResponse = {
  mode: string
  period_eval: string
  semester_eval: string
  period_alternatives: string[]
  semester_alternatives: string[]
}

type Props = {
  classroom: string
  code: string
  subject: string
  competency: string
  current: string
  semesterGoal: string
  goal: string
  previous: string
  content: string
  method: string
  criteria: string
  obs11_2: string
  canWrite: boolean
  aiMode: 'off' | 'mock' | 'gemini'
  onObs11_2Change: (value: string) => void
  onApplyDraft: (periodEval: string, semesterEval: string, overwrite: boolean) => void
}

function toggleLine(text: string, sentence: string): string {
  const lines = text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
  if (lines.includes(sentence)) {
    return lines.filter(l => l !== sentence).join('\n')
  }
  return [...lines, sentence].join('\n')
}

export default function Eval2026AiWorkflow({
  classroom,
  code,
  subject,
  competency,
  current,
  semesterGoal,
  goal,
  previous,
  content,
  method,
  criteria,
  obs11_2,
  canWrite,
  aiMode,
  onObs11_2Change,
  onApplyDraft,
}: Props) {
  // 1단계: 학생 특성 (선택)
  const [step1Open, setStep1Open] = useState(true)
  const [step1Tab, setStep1Tab] = useState<'checklist' | 'paste'>('checklist')
  const [profileLearning, setProfileLearning] = useState('')
  const [profileLife, setProfileLife] = useState('')
  const [profileHealth, setProfileHealth] = useState('')
  const [checklist, setChecklist] = useState<string[]>([])

  // 3단계: AI 관찰 근거 예시 30+30개 & 두 관찰 근거 칸
  const [reviewed, setReviewed] = useState(false)
  const [loadingExamples, setLoadingExamples] = useState(false)
  const [examples, setExamples] = useState<ObsExamplesResponse | null>(null)
  const [exampleTab, setExampleTab] = useState<'8_10' | '11_2'>('11_2')
  const [obs8_10, setObs8_10] = useState('')

  // 4단계: AI 평가 초안 생성
  const [loadingDraft, setLoadingDraft] = useState(false)
  const [draftResult, setDraftResult] = useState<AiEvalDraftResponse | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [infoMsg, setInfoMsg] = useState('')

  const missingRequired: string[] = []
  if (!code) missingRequired.push('학생코드')
  if (!subject.trim()) missingRequired.push('과목')
  if (!competency.trim()) missingRequired.push('핵심지도역량')
  if (!current.trim()) missingRequired.push('학기 현행수준')
  if (!semesterGoal.trim()) missingRequired.push('2학기 목표')
  if (!goal.trim()) missingRequired.push('11-2월 목표')

  function toggleChecklistItem(item: string) {
    setChecklist(prev => (prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]))
  }

  async function handleFetchExamples() {
    setErrorMsg('')
    setInfoMsg('')
    if (missingRequired.length > 0) {
      setErrorMsg(`필수 항목을 먼저 입력하세요: ${missingRequired.join(', ')}`)
      return
    }
    if (aiMode === 'gemini' && !reviewed) {
      setErrorMsg('외부 AI 전송 전 아래 개인정보 확인 체크박스를 먼저 선택해 주세요.')
      return
    }
    setLoadingExamples(true)
    try {
      const res = await apiRequest<ObsExamplesResponse>(
        `/evaluations/observation-examples?reviewed=${reviewed ? 'true' : 'false'}`,
        {
          method: 'POST',
          body: JSON.stringify({
            classroom,
            code,
            subject,
            competency,
            current,
            semester_goal: semesterGoal,
            goal,
            previous,
            content,
            method,
            criteria,
            profile_learning: profileLearning,
            profile_life: profileLife,
            profile_health: profileHealth,
            checklist,
          }),
        }
      )
      setExamples(res)
      const c1 = res.period_8_10.reduce((s, g) => s + g.items.length, 0)
      const c2 = res.period_11_2.reduce((s, g) => s + g.items.length, 0)
      setInfoMsg(`관찰 근거 예시를 불러왔습니다 (8-10월 ${c1}개 · 11-2월 ${c2}개). 해당하는 문장을 체크해 수정하세요.`)
    } catch (e) {
      setErrorMsg(e instanceof ApiError ? e.message : '관찰 근거 예시를 불러오지 못했습니다.')
    } finally {
      setLoadingExamples(false)
    }
  }

  async function handleGenerateDraft() {
    setErrorMsg('')
    setInfoMsg('')
    if (!obs11_2.trim()) {
      setErrorMsg('11-2월 관찰 근거 칸을 먼저 채워 주세요(예시 문장을 체크하거나 직접 입력).')
      return
    }
    if (aiMode === 'gemini' && !reviewed) {
      setErrorMsg('외부 AI 전송 전 개인정보 확인 체크박스를 선택해 주세요.')
      return
    }
    setLoadingDraft(true)
    try {
      const res = await apiRequest<AiEvalDraftResponse>(
        `/evaluations/ai-draft?reviewed=${reviewed ? 'true' : 'false'}`,
        {
          method: 'POST',
          body: JSON.stringify({
            classroom,
            code,
            subject,
            competency,
            current,
            semester_goal: semesterGoal,
            goal,
            criteria,
            previous,
            obs_8_10: obs8_10,
            obs_11_2: obs11_2,
          }),
        }
      )
      setDraftResult(res)
      setInfoMsg('경은학교 결재 스타일의 11-2월 평가·2학기 평가 초안을 생성했습니다. 아래에서 확인 후 반영하세요.')
    } catch (e) {
      setErrorMsg(e instanceof ApiError ? e.message : 'AI 평가 초안을 생성하지 못했습니다.')
    } finally {
      setLoadingDraft(false)
    }
  }

  const activeGroups = examples ? (exampleTab === '8_10' ? examples.period_8_10 : examples.period_11_2) : []
  const activeText = exampleTab === '8_10' ? obs8_10 : obs11_2

  return (
    <div className="no-print" style={{ display: 'grid', gap: 14, marginBottom: 18 }}>
      {/* 1단계: 학생 특성 (선택) */}
      <section className="card" style={{ borderLeft: '4px solid #3b82f6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <span className="badge badge-info" style={{ marginRight: 8 }}>1단계 (선택)</span>
            <strong style={{ fontSize: '0.96rem' }}>학생 특성 파악 · 2026 이해자료 붙여넣기 또는 유형 체크리스트</strong>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {checklist.length > 0 && <span className="badge badge-success">체크 {checklist.length}개</span>}
            <button type="button" className="btn btn-outline" onClick={() => setStep1Open(v => !v)} style={{ padding: '4px 10px', fontSize: '0.82rem' }}>
              {step1Open ? '접기' : '펼치기'}
            </button>
          </div>
        </div>

        {step1Open && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={step1Tab === 'checklist' ? 'btn btn-primary' : 'btn btn-outline'}
                onClick={() => setStep1Tab('checklist')}
              >
                경은학교 학생 유형 체크리스트 (8영역)
              </button>
              <button
                type="button"
                className={step1Tab === 'paste' ? 'btn btn-primary' : 'btn btn-outline'}
                onClick={() => setStep1Tab('paste')}
              >
                2026 학생정보 및 이해자료 붙여넣기 (학습·생활·건강면)
              </button>
            </div>

            {step1Tab === 'checklist' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                {EVAL2026_CHECKLIST_DOMAINS.map(domain => (
                  <div key={domain.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: '#f8fafc' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: 6, color: '#1e3a8a' }}>{domain.title}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {domain.items.map(item => {
                        const on = checklist.includes(item)
                        return (
                          <label key={item} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: '0.82rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={!canWrite}
                              onChange={() => toggleChecklistItem(item)}
                              style={{ marginTop: 2 }}
                            />
                            <span>{item}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ fontSize: '0.82rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 10px' }}>
                  학생 실명·보호자명·연락처·진단명·복용약 이름은 빼고 붙여넣어 주세요. 이 칸은 AI 관찰 근거 예시 생성 참고용이며 시트에 원문 저장되지 않습니다.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.84rem', marginBottom: 4 }}>학습면 (선택)</label>
                    <textarea
                      rows={4}
                      value={profileLearning}
                      disabled={!canWrite}
                      onChange={e => setProfileLearning(e.target.value)}
                      placeholder="읽기·쓰기·수·과제 이해·참여 태도 등을 붙여넣으세요."
                      style={{ width: '100%', padding: 8, fontSize: '0.84rem', borderRadius: 6, border: '1px solid var(--border)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.84rem', marginBottom: 4 }}>생활면 (선택)</label>
                    <textarea
                      rows={4}
                      value={profileLife}
                      disabled={!canWrite}
                      onChange={e => setProfileLife(e.target.value)}
                      placeholder="의사소통·신변처리·또래 상호작용·규칙 수용 등을 붙여넣으세요."
                      style={{ width: '100%', padding: 8, fontSize: '0.84rem', borderRadius: 6, border: '1px solid var(--border)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.84rem', marginBottom: 4 }}>건강면 (선택)</label>
                    <textarea
                      rows={4}
                      value={profileHealth}
                      disabled={!canWrite}
                      onChange={e => setProfileHealth(e.target.value)}
                      placeholder="체력·감각 특성·활동 시 유의사항(진단명·약명 제외)을 붙여넣으세요."
                      style={{ width: '100%', padding: 8, fontSize: '0.84rem', borderRadius: 6, border: '1px solid var(--border)' }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3·4단계: AI 관찰 근거 예시 30+30개 보기 → 선택·수정 → AI 평가 초안 생성 */}
      <section className="card" style={{ borderLeft: '4px solid #16a34a' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div>
            <span className="badge badge-success" style={{ marginRight: 8 }}>3·4단계 (AI 도우미)</span>
            <strong style={{ fontSize: '0.96rem' }}>관찰 근거 예시(30+30) 선택·수정 → 경은학교 결재 스타일 평가 초안 생성</strong>
          </div>
          <span className="badge badge-info">
            {aiMode === 'gemini' ? 'Gemini API 연결됨' : aiMode === 'mock' ? 'Mock AI 모드' : '로컬 예시·결재 문체 모드'}
          </span>
        </div>

        {aiMode === 'gemini' && (
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.84rem', marginBottom: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} />
            <span>입력 내용에 학생 실명·연락처·진단명 등 개인정보가 없음을 확인했습니다(외부 AI 전송 전 필수).</span>
          </label>
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canWrite || loadingExamples}
            onClick={handleFetchExamples}
          >
            {loadingExamples ? '관찰 근거 60개 생성 중...' : '① 관찰 근거 예시문장 보기 (AI 기능 · 8-10월 30개 + 11-2월 30개)'}
          </button>
          <button
            type="button"
            className="btn btn-success"
            disabled={!canWrite || loadingDraft}
            onClick={handleGenerateDraft}
            style={{ background: '#15803d', color: '#fff', border: 'none' }}
          >
            {loadingDraft ? '결재 스타일 평가 초안 생성 중...' : '② AI 평가 초안 생성 (11-2월 평가 + 2학기 평가)'}
          </button>
        </div>

        {errorMsg && (
          <div style={{ padding: '8px 12px', borderRadius: 6, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.85rem', marginBottom: 10 }}>
            {errorMsg}
          </div>
        )}
        {infoMsg && (
          <div style={{ padding: '8px 12px', borderRadius: 6, background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', fontSize: '0.85rem', marginBottom: 10 }}>
            {infoMsg}
          </div>
        )}

        {/* 30+30 관찰 근거 예시 선택 패널 */}
        {examples && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginBottom: 12, background: '#fafafa' }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={exampleTab === '8_10' ? 'btn btn-primary' : 'btn btn-outline'}
                onClick={() => setExampleTab('8_10')}
              >
                8-10월 관찰 근거 예시 ({examples.period_8_10.reduce((s, g) => s + g.items.length, 0)}개)
              </button>
              <button
                type="button"
                className={exampleTab === '11_2' ? 'btn btn-primary' : 'btn btn-outline'}
                onClick={() => setExampleTab('11_2')}
              >
                11-2월 관찰 근거 예시 ({examples.period_11_2.reduce((s, g) => s + g.items.length, 0)}개)
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10, maxHeight: 360, overflowY: 'auto', paddingRight: 4 }}>
              {activeGroups.map(group => (
                <div key={group.group} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 8, background: '#fff' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 6, color: '#0f172a' }}>{group.group}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {group.items.map((sentence, idx) => {
                      const on = activeText.includes(sentence)
                      return (
                        <label
                          key={`${group.group}-${idx}`}
                          style={{
                            display: 'flex',
                            gap: 6,
                            alignItems: 'flex-start',
                            fontSize: '0.81rem',
                            lineHeight: 1.45,
                            cursor: 'pointer',
                            padding: '3px 4px',
                            borderRadius: 4,
                            background: on ? '#eff6ff' : 'transparent',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={!canWrite}
                            onChange={() => {
                              if (exampleTab === '8_10') {
                                setObs8_10(prev => toggleLine(prev, sentence))
                              } else {
                                onObs11_2Change(toggleLine(obs11_2, sentence))
                              }
                            }}
                            style={{ marginTop: 2 }}
                          />
                          <span>{sentence}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 두 관찰 근거 입력칸 (선택된 문장을 교사가 직접 수정) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem', marginBottom: 4 }}>
              8-10월 관찰 근거 (선택 · 수정 가능)
            </label>
            <textarea
              rows={4}
              value={obs8_10}
              disabled={!canWrite}
              onChange={e => setObs8_10(e.target.value)}
              placeholder="위 8-10월 예시 문장을 체크하거나 실제 관찰 사실을 직접 입력·수정하세요."
              style={{ width: '100%', padding: 8, fontSize: '0.85rem', borderRadius: 6, border: '1px solid var(--border)' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem', marginBottom: 4 }}>
              11-2월 관찰 근거 * (선택 · 수정 가능 — 평가 초안 핵심 근거)
            </label>
            <textarea
              rows={4}
              value={obs11_2}
              disabled={!canWrite}
              onChange={e => onObs11_2Change(e.target.value)}
              placeholder="위 11-2월 예시 문장을 체크하거나 실제 관찰 사실을 직접 입력·수정하세요."
              style={{ width: '100%', padding: 8, fontSize: '0.85rem', borderRadius: 6, border: '1px solid var(--border)' }}
            />
          </div>
        </div>

        {/* 4단계: 생성된 AI 평가 초안 미리보기 & 반영 */}
        {draftResult && (
          <div style={{ marginTop: 14, padding: 12, borderRadius: 8, border: '1px solid #86efac', background: '#f0fdf4' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <strong style={{ fontSize: '0.92rem', color: '#14532d' }}>생성된 경은학교 결재 스타일 평가 초안</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canWrite}
                  onClick={() => onApplyDraft(draftResult.period_eval, draftResult.semester_eval, false)}
                >
                  빈 칸에만 반영
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={!canWrite}
                  onClick={() => onApplyDraft(draftResult.period_eval, draftResult.semester_eval, true)}
                >
                  두 평가 칸에 덮어쓰기
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
              <div style={{ background: '#fff', padding: 10, borderRadius: 6, border: '1px solid #bbf7d0' }}>
                <div style={{ fontWeight: 700, fontSize: '0.83rem', color: '#166534', marginBottom: 4 }}>11-2월 평가 초안</div>
                <div style={{ fontSize: '0.86rem', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{draftResult.period_eval}</div>
              </div>
              <div style={{ background: '#fff', padding: 10, borderRadius: 6, border: '1px solid #bbf7d0' }}>
                <div style={{ fontWeight: 700, fontSize: '0.83rem', color: '#166534', marginBottom: 4 }}>2학기 평가 초안</div>
                <div style={{ fontSize: '0.86rem', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{draftResult.semester_eval}</div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
