'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AuthCheck } from '../components/AuthProvider'
import AppShell from '../components/AppShell'
import { IEP_DOMAINS, IEP_STAGES } from '../components/doc'

interface FlowStage {
  id: string
  step: string
  title: string
  route: string
  color: string
  bg: string
  inputs: string[]
  algorithm: string[]
  outputs: string[]
  sheetTabs: string[]
  nextLink: string
}

const MAIN_STAGES: FlowStage[] = [
  {
    id: 'profile',
    step: '⓪',
    title: '학생 특성 요약 (기초조사)',
    route: '/profile',
    color: '#0284c7',
    bg: '#f0f9ff',
    inputs: [
      'PBSTeam TierStatus(읽기 전용) → 학급학생 탭에 동기화된 4자리 학생코드(190명 · 32학급)',
      'PBSTeam 일반화 예시 은행(profileBank) 체크 선택 (학습·의사소통·생활·건강·효과적 지도)',
      '특이사항·보호자 의견(해당 없음 체크 + 선택 입력)',
    ],
    algorithm: [
      '개인정보 필터(PRIVATE_TEXT): 실명·연락처·생년월일·진단명·약물명 포함 시 저장 전 422 차단',
      '4자리 숫자 학생코드(^[0-9]{4}$) 및 담당 학급 재학생 소속 검증(require_class + require_enrolled)',
      '작성 화면 표 = 인쇄 양식(StudentProfileSheet) 단일 렌더링, 작성자 범례(■ 담임 · ● 자동) 표시',
    ],
    outputs: [
      '학생 탭에 학년도·학급·학생코드·특성JSON 덧붙이기 저장(최신본 자동 복원)',
      '① IEP 5영역 현행수준 작성의 출발점 근거 및 A4 1쪽·HWPX 출력',
    ],
    sheetTabs: ['학생', '학급학생'],
    nextLink: '학생별 의사소통·생활·지원 특성 파악 완료 → 5영역 계획 수립 ↓',
  },
  {
    id: 'iep',
    step: '①',
    title: 'IEP 작성 (5영역 · 12단계)',
    route: '/iep',
    color: '#2563eb',
    bg: '#eff6ff',
    inputs: [
      '고정 5영역 상수(의사소통 · 자립생활 · 신체활동 · 여가활동 · 생활적응) × 한 해 순환 12단계',
      '교수법 11종 체크(MethodPicker) + 영역·수준별 예시 문장(구어 문장 / 낱말·포인팅 / AAC·몸짓)',
      '2학기 계획(7단계) 진입 시 1학기 평가(6단계) 저장본 자동 조회·연계 카드 표시',
    ],
    algorithm: [
      '앞 단계(현행수준·목표·1학기 평가)가 비어 있으면 표 위에 노란 안내 1줄(StageNotice)만 띄우고 입력은 막지 않음',
      '1학기 6단계(목표→3-4월 목표/평가→5-7월 목표/평가→1학기 평가)와 2학기 6단계를 12단계 띠로 실시간 진행률 집계',
      '저장 시 학기 단위(IEP 탭 1행) + 기간 단위(IEP기간 탭 2행)로 정규화 분리 저장',
    ],
    outputs: [
      'IEP 탭(현행수준·학기목표·학기평가·특이사항·보호자의견) + IEP기간 탭(목표·내용·방법·평가계획·기간평가)',
      '② 모니터링 시행기록에 기간 목표 자동 연계 · 학생 1명×5영역×학기 전체 A4 인쇄',
    ],
    sheetTabs: ['IEP', 'IEP기간'],
    nextLink: '5영역 기간 목표가 ② 모니터링 시행기록으로 자동 연계 ↓',
  },
  {
    id: 'monitoring',
    step: '②',
    title: '모니터링 시행기록',
    route: '/monitoring',
    color: '#0891b2',
    bg: '#ecfeff',
    inputs: [
      '① IEP기간 탭에서 해당 학생·영역·기간의 기간 목표 자동 불러오기',
      '시행 행(TrialRows): 날짜 | T1~T5 O/X | 촉진 수준(1 신체촉진 ~ 5 독립) | 의사소통 방식(구어·포인팅·몸짓·AAC)',
      '목표 준거(%) 설정(기본 80% = 5회 중 4회)',
    ],
    algorithm: [
      '기록된 O/X 시행만 집계해 달성률(성공/전체×100), 독립(5단계) 비율, 평균 촉진 수준 자동 산출',
      '성취 상태 자동 판정: 달성률 ≥ 준거 → 달성 / 50% 미만 또는 저촉진 정체 → 촉진수정필요 / 그 외 → 진행중',
      '인쇄 색 보존(printColorAdjust: exact) CSS 막대 추이 그래프 생성 및 근거 요약 문장 자동 합성',
    ],
    outputs: [
      '시행기록 탭에 JSON 배열로 저장(목표 준거·촉진 수정 메모 포함)',
      '③ 기간 평가·학기 평가 AI 초안(POST /api/v1/iep/draft)의 객관적 수치·촉구·의사소통 근거 공급',
    ],
    sheetTabs: ['시행기록'],
    nextLink: '실제 기록된 시행 횟수·촉진·의사소통 근거를 평가 초안으로 자동 전달 ↓',
  },
  {
    id: 'eval',
    step: '③',
    title: '기간·학기 평가 (2026 도우미 · 2027 평가)',
    route: '/eval-2026',
    color: '#7c3aed',
    bg: '#f5f3ff',
    inputs: [
      '2026 평가 도우미: 시트 붙여넣기(TSV 검증·이름열 차단) 또는 직접 입력 + 11-2월 관찰 근거(TimelineRows) + 8-10월 평가',
      '2027 IEP 평가: ② 모니터링 시행기록(시행기록 탭) + 두 기간 평가 근거',
    ],
    algorithm: [
      '무근거 생성 원천 차단: 관찰·시행기록이 없으면 칸을 비우고 추가 입력을 안내(목표 문장으로 성취를 지어내지 않음)',
      '학기 평가 조건 검증: 해당 학기 두 기간의 근거가 모두 있을 때만 학기 평가 초안 후보를 생성',
      '외부 AI(Gemini) 전송 전 4자리 이상 숫자 스크러빙([번호 삭제])·코드/학급/실명 제외 → 교사 확인 후 빈 칸에만 반영/덧붙이기',
      '동시 수정 충돌 방지(2026평가): 이전저장ID·묶음행수·요청해시 검증 및 동일 Request-Id 멱등 재시도 지원',
    ],
    outputs: [
      '2026평가 탭(22열 이력 보존) / IEP·IEP기간 평가 열 저장',
      '칸별 글자 수 표시 + 나이스 복사(감사 로그 기록) · 다음 학기 현행수준 근거로 환류',
    ],
    sheetTabs: ['2026평가', 'IEP', 'IEP기간'],
    nextLink: '확정된 계획·평가·시행 결과를 지원팀 협의록 및 공식 출력으로 전달 ↓',
  },
  {
    id: 'meeting',
    step: '④',
    title: '협의록 · A4 인쇄 · HWPX · NEIS',
    route: '/meeting',
    color: '#059669',
    bg: '#ecfdf5',
    inputs: [
      '학생별 IEP 수립·평가 현황 + 지원팀 참석 역할 체크(담임·교과·치료지원·실무사·과정부장·보호자 — 실명 미사용)',
      '협의 경위(TimelineRows) · 영역별 협의 내용 · 교과/보호자/부장 의견(NaRow) · 결정 사항',
    ],
    algorithm: [
      '작성 화면 표(DocSheet)와 동일한 컴포넌트를 edit={false}로 렌더링해 A4 1쪽(703×1,032px, 여백 12mm) 행 단위 쪽수 실측',
      '브라우저 내 HWPX 빌더(hwpx.ts + hwpx-base)가 화면 DOM 표를 한글 XML(section0.xml)과 무압축 ZIP으로 즉시 생성',
      '인쇄·HWPX 저장·나이스 복사 실행 전 감사 로그 API(/print-audit) 호출 → 접속기록 탭에 HMAC 서명 누적',
    ],
    outputs: [
      '협의록 탭 저장 + 접속기록 탭(일시·동작·계정HMAC) 덧붙이기 기록',
      '결재 보관용 A4 PDF/인쇄·한글(HWPX) 파일 및 나이스(NEIS) 붙여넣기 완료',
    ],
    sheetTabs: ['협의록', '접속기록'],
    nextLink: '개별화교육지원팀 결재·보관 및 다음 학기·다음 학년도 순환 완료 ✓',
  },
]

const SHEET_MAP = [
  {
    tab: 'PBSTeam Users (외부·읽기전용)',
    key: 'ID',
    writers: 'PBSTeam 전용 (이 앱 쓰기 금지)',
    readers: '로그인 인증 · 역할(관리자/과정부장/담임) · 담당 학급 범위(scope.py · pilot.py)',
  },
  {
    tab: 'PBSTeam TierStatus (외부·읽기전용)',
    key: '학생코드',
    writers: 'PBSTeam 전용 (실명 원천 제외)',
    readers: '관리자 명단 동기화 → 학급학생 탭 4자리 코드 갱신',
  },
  {
    tab: '학급학생',
    key: '학급 · 학생코드',
    writers: 'PBST 재학생 명단 동기화 (관리자)',
    readers: '전 화면 학생코드 선택기 · 재학생 소속 검증(require_enrolled) · 현황판 집계',
  },
  {
    tab: '2026평가',
    key: '학년도·학기·학급·학생코드·과목 (이력 누적)',
    writers: '2026 평가 도우미 (/eval-2026)',
    readers: '학급 작성 현황 · 충돌 비교(409) · 나이스 복사 · A4/HWPX 출력 · 운영 홈 KPI',
  },
  {
    tab: '학생',
    key: '학년도·학급·학생코드 (최신본 복원)',
    writers: '⓪ 학생 특성 요약 (/profile)',
    readers: '학생 특성 재편집 · A4/HWPX 출력 · 운영 홈/현황판 집계',
  },
  {
    tab: 'IEP / IEP기간',
    key: '학년도·학기·학급·학생코드·영역(·기간)',
    writers: '① IEP 작성 5영역·12단계 (/iep)',
    readers: '1학기 평가→2학기 현행수준 연계 · ② 모니터링 목표 연계 · 5영역 학기 전체 인쇄',
  },
  {
    tab: '시행기록',
    key: '학년도·학기·학급·학생코드·영역·기간',
    writers: '② 모니터링 시행기록 (/monitoring)',
    readers: '달성률·성취상태·추이 그래프 · ① IEP 기간/학기 평가 AI 초안 근거(/api/v1/iep/draft)',
  },
  {
    tab: '협의록',
    key: '학년도·학기·학급·학생코드·협의구분',
    writers: '③ 개별화교육지원팀 협의록 (/meeting)',
    readers: '협의록 재편집 · A4/HWPX 출력 · 운영 홈/현황판 집계',
  },
  {
    tab: '접속기록 (HMAC)',
    key: '덧붙이기 전용 (일시·동작·계정HMAC)',
    writers: '로그인 · 로그인 실패 제한 · 인쇄 · HWPX 저장 · 나이스 복사',
    readers: '분산 로그인 실패 제한(login_throttle) · 보안 감사 추적',
  },
]

export default function IepFlowchartPage() {
  const [selectedId, setSelectedId] = useState<string>('profile')
  const activeStage = MAIN_STAGES.find(s => s.id === selectedId) || MAIN_STAGES[0]

  return (
    <AuthCheck>
      <AppShell
        currentPage="flowchart"
        title="IEP운영흐름도 (기능 작동 방식 · 데이터 흐름 알고리즘)"
        subtitle="PBSTeam 계정·재학생 명단에서 학생 특성, 5영역·12단계 IEP, 시행기록, 평가 초안, 협의록, 출력까지 데이터가 흐르는 전체 구조"
        headerActions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href="/eval-2026" className="btn btn-primary">
              📝 2026 평가 도우미 열기 →
            </Link>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              🖨️ 흐름도 인쇄
            </button>
          </div>
        }
      >
        {/* 결론 먼저 요약 띠 */}
        <div
          className="card"
          style={{
            marginBottom: 16,
            background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
            border: '1px solid #bfdbfe',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#1e3a8a', marginBottom: 6 }}>
            한눈에 보는 핵심 원리: 관찰·시행 근거가 목표에서 평가·출력까지 끊김 없이 흐릅니다
          </div>
          <div style={{ fontSize: '0.9rem', color: '#1e293b', lineHeight: 1.7 }}>
            <strong>경은PBST</strong>와 동일한 계정·권한·<strong>4자리 학생코드</strong>로 시작해,{' '}
            <strong>⓪ 학생 특성 요약</strong> → <strong>① IEP 5영역·12단계 계획</strong> →{' '}
            <strong>② 모니터링 시행기록(T1~T5 O/X · 촉진 1~5 · 달성률 자동 계산)</strong> →{' '}
            <strong>③ 기간·학기 평가(근거 기반 AI 초안 · 나이스 복사)</strong> →{' '}
            <strong>④ 협의록 · A4 실측 인쇄 · 한글(HWPX)</strong>까지 모든 문서가 동일한 양식 표로 연결됩니다.
          </div>
        </div>

        {/* 1. 원천 데이터 → 권한 검증 → 5단계 인터랙티브 흐름도 */}
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div className="card-title">1. IEP 운영 데이터 흐름도 (단계를 누르면 입력 → 처리 알고리즘 → 출력을 봅니다)</div>
            <span className="badge badge-info">Zero-PII · 4자리 학생코드 전용</span>
          </div>

          {/* 상단 원천 데이터 2종 */}
          <div className="grid-2" style={{ marginBottom: 14 }}>
            <div style={{ padding: '12px 14px', borderRadius: 10, background: '#f8fafc', border: '1.5px dashed #64748b' }}>
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a', marginBottom: 4 }}>
                🔐 원천 A · PBSTeam 운영 시트 (읽기 전용 · 쓰기 금지)
              </div>
              <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.55 }}>
                • <strong>Users</strong>: 로그인 검증 · 역할(관리자/과정부장/담임) · 담당 학급 범위 산출(PBSTeam·GES-CU 동일)
                <br />• <strong>TierStatus</strong>: 재학생(O)의 <strong>학급 + 4자리 학생코드</strong>만 비식별 동기화(실명·건강메모 원천 제외)
              </div>
            </div>
            <div style={{ padding: '12px 14px', borderRadius: 10, background: '#f8fafc', border: '1.5px dashed #2563eb' }}>
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#1e3a8a', marginBottom: 4 }}>
                📚 원천 B · 경은학교 IEP 기준 상수 &amp; 예시 문장 은행
              </div>
              <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.55 }}>
                • <strong>고정 5영역 × 12단계</strong>: {IEP_DOMAINS.join(' · ')} (국립특수교육원 서식 칸 순서)
                <br />• <strong>예시 은행(docBank · profileBank)</strong>: 구어 문장 / 낱말·포인팅 / AAC·몸짓 수준 + 교수법 11종
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'center', fontSize: '0.85rem', fontWeight: 800, color: '#475569', margin: '4px 0 12px' }}>
            ▼ 형제 앱 공통 RBAC 권한·학급 범위 검증 후 5단계 순환 파이프라인 진입 ▼
          </div>

          {/* 5단계 인터랙티브 카드 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10, marginBottom: 16 }}>
            {MAIN_STAGES.map((st, idx) => {
              const active = st.id === activeStage.id
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedId(st.id)}
                  aria-pressed={active}
                  style={{
                    textAlign: 'left',
                    padding: '14px 12px',
                    borderRadius: 12,
                    cursor: 'pointer',
                    border: active ? `2.5px solid ${st.color}` : '1.5px solid #cbd5e1',
                    background: active ? st.bg : '#fff',
                    boxShadow: active ? '0 4px 12px rgba(15,23,42,0.1)' : 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 8,
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span
                        style={{
                          background: st.color,
                          color: '#fff',
                          fontWeight: 900,
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: '0.84rem',
                        }}
                      >
                        {st.step}단계
                      </span>
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: st.color }}>
                        {idx < MAIN_STAGES.length - 1 ? '다음 연계 →' : '출력 완성 ✓'}
                      </span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#0f172a', marginBottom: 4 }}>{st.title}</div>
                    <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: 1.45 }}>
                      저장: <strong>{st.sheetTabs.join(' · ')}</strong>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: st.color, fontWeight: 700 }}>
                    {active ? '▼ 아래 상세 알고리즘 표시 중' : '클릭해 상세 흐름 보기'}
                  </div>
                </button>
              )
            })}
          </div>

          {/* 선택된 단계의 상세 알고리즘 박스 */}
          <div
            data-flow-detail
            style={{
              padding: 16,
              borderRadius: 12,
              background: activeStage.bg,
              border: `2px solid ${activeStage.color}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <div style={{ fontWeight: 900, fontSize: '1.05rem', color: '#0f172a' }}>
                {activeStage.step} {activeStage.title} — 작동 알고리즘 상세
              </div>
              <Link href={activeStage.route} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.84rem' }}>
                이 화면 바로 열기 ({activeStage.route}) →
              </Link>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12 }}>
              <div style={{ background: '#fff', borderRadius: 10, padding: 12, border: '1px solid #cbd5e1' }}>
                <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#334155', marginBottom: 6 }}>📥 1. 들어오는 데이터 (Input)</div>
                <ul style={{ paddingLeft: 18, fontSize: '0.83rem', color: '#334155', lineHeight: 1.6 }}>
                  {activeStage.inputs.map(x => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div style={{ background: '#fff', borderRadius: 10, padding: 12, border: `1.5px solid ${activeStage.color}` }}>
                <div style={{ fontWeight: 800, fontSize: '0.86rem', color: activeStage.color, marginBottom: 6 }}>⚙️ 2. 자동 처리 알고리즘 (Process)</div>
                <ul style={{ paddingLeft: 18, fontSize: '0.83rem', color: '#0f172a', lineHeight: 1.6 }}>
                  {activeStage.algorithm.map(x => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div style={{ background: '#fff', borderRadius: 10, padding: 12, border: '1px solid #cbd5e1' }}>
                <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#047857', marginBottom: 6 }}>📤 3. 저장 및 다음 연계 (Output)</div>
                <ul style={{ paddingLeft: 18, fontSize: '0.83rem', color: '#334155', lineHeight: 1.6 }}>
                  {activeStage.outputs.map(x => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div style={{ marginTop: 10, fontSize: '0.82rem', fontWeight: 800, color: activeStage.color, textAlign: 'right' }}>
              {activeStage.nextLink}
            </div>
          </div>
        </div>

        {/* 2. 한 해 순환 12단계 알고리즘 */}
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div className="card-title">2. 학생 × 5영역 한 해 순환 12단계 알고리즘 (1학기 6단계 → 2학기 6단계 연계)</div>
            <span className="badge badge-ok">6단계(1학기 평가) → 7단계(2학기 현행수준) 자동 연결</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 8 }}>
            {IEP_STAGES.map(st => {
              const isS1 = st.semester === '1'
              const isBridge = st.order === 6 || st.order === 7
              return (
                <div
                  key={st.id}
                  style={{
                    padding: '10px 11px',
                    borderRadius: 10,
                    border: isBridge ? '2px solid #0284c7' : `1px solid ${isS1 ? '#bfdbfe' : '#ddd6fe'}`,
                    background: isBridge ? '#f0f9ff' : isS1 ? '#f8fbff' : '#faf5ff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: 5,
                        background: isS1 ? '#2563eb' : '#7c3aed',
                        color: '#fff',
                      }}
                    >
                      {st.order}단계
                    </span>
                    <span style={{ fontSize: '0.73rem', color: '#64748b', fontWeight: 700 }}>{st.timing}</span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0f172a' }}>{st.label}</div>
                  <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: 2 }}>
                    {st.kind === 'semester_plan'
                      ? st.order === 7
                        ? '1학기 평가 연계 → 현행수준·목표'
                        : '현행수준 · 학기 목표'
                      : st.kind === 'period_plan'
                      ? '목표 · 내용 · 방법 · 평가계획'
                      : st.kind === 'period_eval'
                      ? '시행기록 근거 → 관찰 평가'
                      : '두 기간 평가 근거 → 종합 평가'}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* 3. 앱 내부 4대 핵심 알고리즘 */}
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div className="card-title">3. 앱 내부 4대 핵심 알고리즘 (권한 · AI 근거 검증 · Zero-PII · 문서 출력)</div>
          </div>
          <div className="grid-2">
            <div style={{ padding: 14, borderRadius: 10, border: '1px solid #bfdbfe', background: '#f8fbff' }}>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#1e3a8a', marginBottom: 6 }}>
                ① 형제 앱(PBSTeam · GES-CU) 공통 RBAC 권한 알고리즘
              </div>
              <div style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.65 }}>
                <div>
                  <strong>• 단일 계정 원장:</strong> PBSTeam <code>Users</code> 탭을 읽기 전용으로 조회(재해시·수정 금지)
                </div>
                <div>
                  <strong>• 범위 판별:</strong> 관리자(및 배정 학급 없는 담당자) → <strong>전교 32학급</strong> / 과정부장 → <strong>소속 과정</strong> / 담임·교과 → <strong>담당 학급</strong>
                </div>
                <div>
                  <strong>• 통합 대비:</strong> 세션·역할·학급 코드(<code>CLASS_MAP</code>) 계약이 세 형제 앱에서 100% 일치
                </div>
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 10, border: '1px solid #ddd6fe', background: '#faf5ff' }}>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#6d28d9', marginBottom: 6 }}>
                ② 근거 기반 AI 초안 · 가명화 · 안전 반영 알고리즘
              </div>
              <div style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.65 }}>
                <div>
                  <strong>• 무근거 차단:</strong> 관찰 메모나 시행기록이 없으면 생성을 중단하고 부족한 근거를 안내
                </div>
                <div>
                  <strong>• 전송 전 가명화:</strong> 4자리 숫자(<code>[번호 삭제]</code>), 학생코드·학급·실명 제외 후 번호 선택만 수신
                </div>
                <div>
                  <strong>• 교사 확정 반영:</strong> 자동 저장 금지 — <strong>빈 칸에만 반영 / 뒤에 덧붙이기</strong>로만 문서에 삽입
                </div>
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 10, border: '1px solid #fecaca', background: '#fef2f2' }}>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#991b1b', marginBottom: 6 }}>
                ③ Zero-PII 4자리 학생코드 보호 · 감사 로그(HMAC) 알고리즘
              </div>
              <div style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.65 }}>
                <div>
                  <strong>• 식별정보 차단:</strong> 모든 API가 4자리 코드만 허용하고 <code>PRIVATE_TEXT</code> 패턴(실명·전화·주민번호 등)을 422 차단
                </div>
                <div>
                  <strong>• 경합 보호:</strong> 2026평가는 <code>저장ID·이전저장ID·묶음행수·요청해시</code>로 동시 덮어쓰기(409) 방지
                </div>
                <div>
                  <strong>• 감사 추적:</strong> 로그인·인쇄·HWPX 저장·나이스 복사 시 <code>접속기록</code> 탭에 HMAC 서명 누적
                </div>
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 10, border: '1px solid #a7f3d0', background: '#ecfdf5' }}>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#065f46', marginBottom: 6 }}>
                ④ 작성 = 인쇄(DocSheet) · A4 실측 · HWPX 출력 알고리즘
              </div>
              <div style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.65 }}>
                <div>
                  <strong>• 통일 양식 표:</strong> 5개 문서 모두 안내 띠 · <code>■ ▲ ●</code> 작성자 범례 · 힌트+자동높이+예시 체크 · <code>해당 없음</code> · <code>※</code> 단서 통일
                </div>
                <div>
                  <strong>• A4 쪽수 실측:</strong> <code>703×1,032px</code> 행 단위 분할로 단일 문서(1쪽) 및 학생 1명×5영역 학기 전체 쪽수 표시
                </div>
                <div>
                  <strong>• HWPX 즉시 생성:</strong> 브라우저에서 DOM 표를 한글 XML로 변환해 서버 전송 없이 파일 내려받기
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Google Sheets 저장소 데이터 흐름표 */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">4. 데이터 저장소(Google Sheets 탭) 읽기·쓰기 흐름표</div>
            <span className="badge badge-ok">이 앱 전용 시트 8탭 + PBSTeam 읽기 전용 2탭</span>
          </div>
          <div className="table-container">
            <table className="dense-table">
              <thead>
                <tr>
                  <th style={{ width: '24%' }}>시트 탭</th>
                  <th style={{ width: '22%' }}>식별 키(저장 기준)</th>
                  <th style={{ width: '24%' }}>데이터를 쓰는 곳 (Write)</th>
                  <th style={{ width: '30%' }}>데이터를 읽어 쓰는 곳 (Read · 연계)</th>
                </tr>
              </thead>
              <tbody>
                {SHEET_MAP.map(row => (
                  <tr key={row.tab}>
                    <td>
                      <strong>{row.tab}</strong>
                    </td>
                    <td style={{ fontSize: '0.83rem', color: '#334155' }}>{row.key}</td>
                    <td style={{ fontSize: '0.84rem' }}>{row.writers}</td>
                    <td style={{ fontSize: '0.84rem', color: '#0f172a' }}>{row.readers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AppShell>
    </AuthCheck>
  )
}
