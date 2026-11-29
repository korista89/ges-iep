import type { WriterRole } from './constants'

export type DocFieldKind =
  | 'auto'
  | 'text'
  | 'hintArea'
  | 'method'
  | 'timeline'
  | 'trials'
  | 'na'

export type DocFieldDef = {
  key: string
  label: string
  writer: WriterRole
  kind: DocFieldKind
  hint?: string
  bankKey?: string
  required?: boolean
  neisLimit?: number // 확인된 나이스 글자 수 제한(미확인이면 undefined → '확인 필요')
  showCopy?: boolean
  rows?: number
  placeholder?: string
}

// 1. 2026 평가 도우미 칸 정의 (기존 2026평가 시트 열 그대로 유지)
export const EVAL2026_PLAN_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'competency',
    label: '이번 학기 핵심 지도 역량 *',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: '2026학년도 필수 선택 항목입니다(지식정보처리·창의적사고·심미적감성·공동체·자기관리·의사소통).',
    bankKey: 'eval2026:competency',
    required: true,
    showCopy: false,
    rows: 1,
  },
  {
    key: 'current',
    label: '학기 현행수준 *',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "현재 할 수 있는 행동과 지원이 필요한 내용을 '~함.'으로 2~3문장 적습니다.",
    bankKey: 'iep:current',
    required: true,
    showCopy: true,
    rows: 2,
  },
  {
    key: 'semester_goal',
    label: '2학기 목표 *',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "조건과 관찰 가능한 행동이 드러나게 '~한다.'로 적습니다.",
    bankKey: 'iep:semester_goal',
    required: true,
    showCopy: true,
    rows: 2,
  },
  {
    key: 'previous',
    label: '8-10월 평가 (선택)',
    writer: 'subject',
    kind: 'hintArea',
    hint: "기존 8-10월 평가가 있으면 붙여넣으세요. 관찰 근거 예시와 2학기 평가 작성에 참고합니다.",
    bankKey: 'iep:period_eval',
    showCopy: true,
    rows: 2,
  },
  {
    key: 'goal',
    label: '11-2월 목표 *',
    writer: 'subject',
    kind: 'hintArea',
    hint: "조건·행동·기준(예: 5회 중 4회)이 드러나게 '~한다.'로 적습니다.",
    bankKey: 'iep:period_goal',
    required: true,
    showCopy: true,
    rows: 2,
  },
  {
    key: 'content',
    label: '11-2월 내용 (선택)',
    writer: 'subject',
    kind: 'hintArea',
    hint: "지도할 하위 활동 내용을 '~하기' 형태로 줄바꿈해 적습니다.",
    bankKey: 'iep:content',
    showCopy: true,
    rows: 2,
  },
  {
    key: 'method',
    label: '11-2월 방법 (선택)',
    writer: 'subject',
    kind: 'method',
    hint: '활용하는 교수법을 체크하고, 필요한 단서나 도구를 한 줄 덧붙입니다.',
  },
  {
    key: 'criteria',
    label: '11-2월 평가 계획 (선택)',
    writer: 'subject',
    kind: 'hintArea',
    hint: "측정 기준(예: 5회 중 4회)을 포함해 '~하는가?' 질문형으로 적습니다.",
    bankKey: 'iep:criteria',
    showCopy: true,
    rows: 2,
  },
] as const

export const EVAL2026_OBSERVATION_FIELD: DocFieldDef = {
  key: 'observation',
  label: '11-2월 관찰 근거',
  writer: 'subject',
  kind: 'timeline',
  hint: '날짜와 실제 관찰 내용을 한 줄씩 적습니다(활동, 반응, 의사소통 방식, 촉구 수준, 기록한 횟수).',
  bankKey: 'iep:observation',
}

export const EVAL2026_RESULT_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'period_eval',
    label: '11-2월 평가',
    writer: 'subject',
    kind: 'hintArea',
    hint: "11-2월 관찰 근거만 바탕으로 실제 수행·촉구·횟수를 '~함.'으로 적습니다.",
    bankKey: 'iep:period_eval',
    showCopy: true,
    rows: 3,
  },
  {
    key: 'semester_eval',
    label: '2학기 평가',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "8-10월과 11-2월 근거를 함께 묶어 성취와 다음 지도를 '~함.'으로 적습니다.",
    bankKey: 'iep:semester_eval',
    showCopy: true,
    rows: 3,
  },
] as const

// 2. 학생 특성 요약 칸 정의 (국립특수교육원 기초조사 실태 순서)
export const STUDENT_PROFILE_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'learning',
    label: '학습면',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "읽기·쓰기·수·과제 참여 태도·생활 기능·강점을 관찰 사실 중심으로 '~함.'으로 적습니다.",
    bankKey: 'learning',
    required: true,
    showCopy: true,
    rows: 3,
  },
  {
    key: 'comm',
    label: '의사소통면',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "표현 방식(구어·포인팅·몸짓·AAC), 지시 이해 수준, 도움·거절·휴식 표현을 '~함.'으로 적습니다.",
    bankKey: 'comm',
    required: true,
    showCopy: true,
    rows: 3,
  },
  {
    key: 'life',
    label: '생활면',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "식사·용변·옷 입기·이동·일과 습관·또래 관계를 '~함.'으로 적습니다.",
    bankKey: 'life',
    required: true,
    showCopy: true,
    rows: 3,
  },
  {
    key: 'health',
    label: '건강·안전면',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "진단명·실명 없이 학교 생활에서 필요한 건강·감각·보장구·안전 지원을 '~함.'으로 적습니다.",
    bankKey: 'health',
    showCopy: true,
    rows: 2,
  },
  {
    key: 'guide',
    label: '효과적 지도·\n지원 방법',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "좋아하는 강화제, 효과적인 단서, 피해야 할 상황, 힘들 때 진정 방법을 '~함.'으로 적습니다.",
    bankKey: 'guide',
    showCopy: true,
    rows: 3,
  },
  {
    key: 'notes',
    label: '특이사항',
    writer: 'homeroom',
    kind: 'na',
    hint: '추가로 전달할 지원·배려 사항이 있을 때만 적습니다.',
    bankKey: 'common:na_notes',
  },
  {
    key: 'guardian',
    label: '보호자 의견',
    writer: 'homeroom',
    kind: 'na',
    hint: '보호자 기초조사나 상담에서 나온 교육 희망 사항을 적습니다.',
    bankKey: 'common:guardian',
  },
] as const

// 3. IEP 작성 (학생×5영역×12단계) 칸 정의
export const IEP_SEMESTER_PLAN_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'current_level',
    label: '현행수준',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "이 영역에서 현재 할 수 있는 행동과 지원이 필요한 점을 '~함.'으로 적습니다.",
    bankKey: 'iep:current',
    required: true,
    showCopy: true,
    rows: 3,
  },
  {
    key: 'semester_goal',
    label: '학기 목표',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "조건과 관찰 가능한 행동이 드러나게 '~한다.'로 적습니다.",
    bankKey: 'iep:semester_goal',
    required: true,
    showCopy: true,
    rows: 2,
  },
] as const

export const IEP_PERIOD_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'goal',
    label: '기간 목표',
    writer: 'subject',
    kind: 'hintArea',
    hint: "조건·행동·기준(예: 5회 중 4회)으로 '~한다.'로 적습니다.",
    bankKey: 'iep:period_goal',
    required: true,
    showCopy: true,
    rows: 2,
  },
  {
    key: 'content',
    label: '지도 내용',
    writer: 'subject',
    kind: 'hintArea',
    hint: "세부 활동 내용을 '~하기' 형태로 줄바꿈해 적습니다.",
    bankKey: 'iep:content',
    showCopy: true,
    rows: 2,
  },
  {
    key: 'method',
    label: '지도 방법',
    writer: 'subject',
    kind: 'method',
    hint: '교수법을 체크하고 필요한 시각 단서나 강화 방법을 덧붙입니다.',
  },
  {
    key: 'criteria',
    label: '평가 계획',
    writer: 'subject',
    kind: 'hintArea',
    hint: "도달 기준을 넣어 '~하는가?' 질문형으로 적습니다.",
    bankKey: 'iep:criteria',
    showCopy: true,
    rows: 2,
  },
  {
    key: 'evaluation',
    label: '기간 평가',
    writer: 'subject',
    kind: 'hintArea',
    hint: "시행기록과 관찰 사실만 바탕으로 수행·촉구·횟수를 '~함.'으로 적습니다.",
    bankKey: 'iep:period_eval',
    showCopy: true,
    rows: 3,
  },
] as const

export const IEP_SEMESTER_TAIL_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'semester_eval',
    label: '학기 평가',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "두 기간 평가와 시행기록만 근거로 학기 성취와 다음 지원 방향을 '~함.'으로 적습니다.",
    bankKey: 'iep:semester_eval',
    showCopy: true,
    rows: 3,
  },
  {
    key: 'notes',
    label: '특이사항',
    writer: 'homeroom',
    kind: 'na',
    hint: '영역 지도 시 유의할 환경·감각·안전 사항이 있을 때만 적습니다.',
    bankKey: 'common:na_notes',
  },
  {
    key: 'guardian_note',
    label: '보호자 의견',
    writer: 'homeroom',
    kind: 'na',
    hint: '이 영역과 관련해 보호자가 전달한 의견이나 가정 연계 사항을 적습니다.',
    bankKey: 'common:guardian',
  },
] as const

// 4. 모니터링 시행기록 선택 칸 정의
export const MONITORING_TAIL_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'adjustment_note',
    label: '촉진 수정·\n지원 메모',
    writer: 'homeroom',
    kind: 'na',
    hint: '촉진 수준 조정, 자료 변경, 휴식 단서 보완 등 실행 중 바꾼 점이 있을 때만 적습니다.',
    bankKey: 'common:na_notes',
  },
] as const

// 5. 개별화교육지원팀 협의록 칸 정의
export const MEETING_FIELDS: readonly DocFieldDef[] = [
  {
    key: 'timeline',
    label: '협의 경위',
    writer: 'homeroom',
    kind: 'timeline',
    hint: '협의 진행 순서대로 날짜와 논의 내용을 한 줄씩 적습니다.',
    bankKey: 'meeting:timeline',
    required: true,
  },
  {
    key: 'agenda',
    label: '영역별 주요\n협의 내용',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "5개 일상생활 영역의 목표·지원·평가 협의 내용을 '~함.'으로 적습니다.",
    bankKey: 'meeting:agenda',
    required: true,
    showCopy: true,
    rows: 3,
  },
  {
    key: 'subject_opinion',
    label: '교과·순회·치료\n지원 교사 의견',
    writer: 'subject',
    kind: 'na',
    hint: '교과·순회·치료지원 교사의 관찰이나 지원 제안이 있을 때만 적습니다.',
    bankKey: 'common:na_notes',
  },
  {
    key: 'guardian_opinion',
    label: '보호자 의견',
    writer: 'homeroom',
    kind: 'na',
    hint: '협의회에 참여한 보호자의 의견이나 가정 연계 희망 사항을 적습니다.',
    bankKey: 'common:guardian',
  },
  {
    key: 'decision',
    label: '협의 결정 사항',
    writer: 'homeroom',
    kind: 'hintArea',
    hint: "담당 역할, 지원 방법, 다음 점검 시기가 드러나게 '~함.'으로 적습니다.",
    bankKey: 'meeting:decision',
    required: true,
    showCopy: true,
    rows: 3,
  },
  {
    key: 'head_review',
    label: '부장·관리자\n확인 의견',
    writer: 'auto',
    kind: 'na',
    hint: '과정부장 또는 관리자의 검토 의견이 있을 때만 적습니다.',
    bankKey: 'common:na_notes',
  },
] as const
