export const IEP_DOMAINS = ['의사소통', '자립생활', '신체활동', '여가활동', '생활적응'] as const
export type IepDomain = (typeof IEP_DOMAINS)[number]

export const IEP_SEMESTERS = ['1', '2'] as const
export type IepSemester = (typeof IEP_SEMESTERS)[number]

export const IEP_PERIODS_BY_SEMESTER: Record<IepSemester, readonly [string, string]> = {
  '1': ['3-4월', '5-7월'],
  '2': ['8-10월', '11-2월'],
} as const

export const IEP_PERIODS = ['3-4월', '5-7월', '8-10월', '11-2월'] as const
export type IepPeriod = (typeof IEP_PERIODS)[number]

export type IepStageKind = 'semester_plan' | 'period_plan' | 'period_eval' | 'semester_eval'

export type IepStageDef = {
  order: number
  id: string
  semester: IepSemester
  period?: IepPeriod
  label: string
  timing: string
  kind: IepStageKind
}

// 한 해 순환 12단계 (학생 × 영역마다 이 순서 그대로 화면·저장·인쇄)
export const IEP_STAGES: readonly IepStageDef[] = [
  { order: 1, id: 's1_plan', semester: '1', label: '1학기 목표', timing: '3월 초', kind: 'semester_plan' },
  { order: 2, id: 'p1_plan', semester: '1', period: '3-4월', label: '3-4월 목표', timing: '3월', kind: 'period_plan' },
  { order: 3, id: 'p1_eval', semester: '1', period: '3-4월', label: '3-4월 평가', timing: '4월 말', kind: 'period_eval' },
  { order: 4, id: 'p2_plan', semester: '1', period: '5-7월', label: '5-7월 목표', timing: '5월 초', kind: 'period_plan' },
  { order: 5, id: 'p2_eval', semester: '1', period: '5-7월', label: '5-7월 평가', timing: '7월', kind: 'period_eval' },
  { order: 6, id: 's1_eval', semester: '1', label: '1학기 평가', timing: '7월 말', kind: 'semester_eval' },
  { order: 7, id: 's2_plan', semester: '2', label: '2학기 계획', timing: '8월', kind: 'semester_plan' },
  { order: 8, id: 'p3_plan', semester: '2', period: '8-10월', label: '8-10월 목표', timing: '8월', kind: 'period_plan' },
  { order: 9, id: 'p3_eval', semester: '2', period: '8-10월', label: '8-10월 평가', timing: '10월 말', kind: 'period_eval' },
  { order: 10, id: 'p4_plan', semester: '2', period: '11-2월', label: '11-2월 목표', timing: '11월 초', kind: 'period_plan' },
  { order: 11, id: 'p4_eval', semester: '2', period: '11-2월', label: '11-2월 평가', timing: '2월', kind: 'period_eval' },
  { order: 12, id: 's2_eval', semester: '2', label: '2학기 평가', timing: '2월', kind: 'semester_eval' },
] as const

export const TEACHING_METHODS = [
  '직접교수',
  '모델링',
  '시각적 촉구',
  '최소-최대 촉진',
  '최대-최소 촉진',
  '시간지연',
  '사회적 상황이야기',
  '자기점검',
  '토큰 강화',
  '행동기술훈련',
  '선택하기 지도',
] as const

export const PROMPT_LEVELS = [
  { level: 1, label: '1 신체촉진' },
  { level: 2, label: '2 모델링' },
  { level: 3, label: '3 제스처' },
  { level: 4, label: '4 간접언어/시각' },
  { level: 5, label: '5 독립' },
] as const

export const COMM_MODES = ['구어', '포인팅', '몸짓', 'AAC'] as const
export type CommMode = (typeof COMM_MODES)[number]

export type WriterRole = 'homeroom' | 'subject' | 'auto'

export const WRITER_META: Record<WriterRole, { symbol: string; label: string }> = {
  homeroom: { symbol: '■', label: '담임 작성' },
  subject: { symbol: '▲', label: '교과·순회·치료지원 교사 작성' },
  auto: { symbol: '●', label: '자동 입력·부장 확인' },
}

export const NOT_APPLICABLE = '해당 없음'
export const NEIS_LIMIT_UNKNOWN = '확인 필요'

export const COMPETENCY_OPTIONS_2026 = [
  '의사소통',
  '자기관리',
  '공동체',
  '지식정보처리',
  '창의적사고',
  '심미적감성',
] as const

export const MEETING_TYPES = ['학기 초 수립 협의', '학기 말 평가 협의', '수시 협의'] as const
export const MEETING_PARTICIPANT_ROLES = [
  '담임교사',
  '교과·순회교사',
  '치료지원 교사',
  '특수교육실무사',
  '과정부장',
  '보호자',
] as const
