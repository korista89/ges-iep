"""경은학교 2026 11-2월/2학기 IEP 평가 도우미 핵심 서비스.

- 12개 영역 기능 특성 체크리스트 정의
- 로컬 규칙 기반 학생 이해자료·기존 IEP 평가문장·IEP 계획 단서 추출
- 과목 × 평가 역량 × 학생 12영역 특성 × IEP 계획 기반 관찰 근거 예시 제안
- 관찰 근거 기반 [과목][역량] 11-2월 평가 / 2학기 평가 AI 초안 생성
- NEIS 기재요령·UTF-8 바이트·금지표현 대체 제안 검사
- 개인정보 보호: 이름·연락처·진단·약물 등 민감정보 외부 AI 전송 원천 차단
"""
import re
from typing import Any, Dict, List, Optional, Tuple

from pydantic import BaseModel, ConfigDict, Field

from app.core.time import today_kst
from app.services.evaluation_draft import _call_llm, ai_mode, scrub

COMPETENCIES_2026: List[str] = [
    "자기관리역량",
    "지식정보처리역량",
    "창의적사고역량",
    "심미적감성역량",
    "협력적의사소통역량",
    "공동체역량",
]

SUBJECTS_2026: List[str] = [
    "과학",
    "국어",
    "기초작업기술",
    "미술",
    "보건",
    "사회",
    "수학",
    "음악",
    "직업준비",
    "진로와 직업",
    "체육",
]

CHECKLIST_DOMAINS: List[Dict[str, Any]] = [
    {
        "key": "comm",
        "label": "1. 의사소통·언어 표현",
        "options": [
            "또래·교사와 문장으로 대화·질문 가능",
            "일상 경험·생각을 짧은 문장으로 설명",
            "핵심 낱말·2~3어절 구어로 의사 표현",
            "친숙한 단어 모방·반향어 형태 발화",
            "AAC 기기·의사소통판으로 의사 표현",
            "그림카드·사진 교환·선택으로 표현",
            "포인팅·손짓·고개 끄덕임으로 반응",
            "교사 손 이끌기·신체 행동으로 요구 표현",
            "시선 맞춤·표정·미소로 수락·흥미 반응",
            "발성·울음·신체 긴장으로 불편감 신호",
            "요구·거부 표현에 시각·모델링 촉구 필요",
            "미확인",
        ],
    },
    {
        "key": "literacy",
        "label": "2. 읽기·쓰기·문해 기능",
        "options": [
            "짧은 글·안내문 읽고 핵심 내용 이해",
            "자신의 생각을 1~2문장으로 써서 표현",
            "친숙한 낱말·생활 표지판 읽기·쓰기",
            "자기 이름·가족 이름 읽기 및 쓰기",
            "글자 보고 따라 쓰기(베껴 쓰기) 가능",
            "점선 덧쓰기·선 긋기·기초 획 연습",
            "도장·스티커·키보드로 쓰기 대체 참여",
            "그림·상징·아이콘 의미 변별 가능",
            "사진·그림과 실물 짝짓기(매칭) 가능",
            "그림책 넘기기·삽화 가리키기 참여",
            "문자 인식 어려움(실물·감각 자료 중심)",
            "미확인",
        ],
    },
    {
        "key": "numeracy",
        "label": "3. 수·시간·화폐·기초 인지",
        "options": [
            "두 자리 이상 덧셈·뺄셈·생활 계산",
            "한 자리 수 덧셈·뺄셈 및 화폐 사용",
            "시계(정시·반)·달력·일정 확인 가능",
            "1~20 수 세기·숫자와 수량 대응",
            "1~5 기초 수 세기·많고 적음 비교",
            "색·모양·크기 기준 분류 및 짝짓기",
            "같은 사물·그림 찾아 연결하기 가능",
            "크다/작다·길다/짧다 등 기초 비교 이해",
            "넣기·꺼내기·쌓기 등 기초 조작 인지",
            "원인-결과(누르면 소리 남 등) 반응",
            "수·상징 개념 어려움(구체물 탐색 중심)",
            "미확인",
        ],
    },
    {
        "key": "task_understanding",
        "label": "4. 지시 이해·과제 수행 방식",
        "options": [
            "3단계 이상 복합 지시 이해·순서 수행",
            "2단계 연속 지시 기억 후 차례로 수행",
            "1단계 단순 언어 지시 즉각 이해·수행",
            "시각 절차표·체크리스트 보고 독립 진행",
            "교사 시범(모델링) 관찰 후 모방 수행",
            "완성 예시품 보고 동일하게 구성·정리",
            "익숙한 반복 루틴 과제는 안내 없이 수행",
            "과제 시작·전환 시 개별 신호·안내 필요",
            "1:1 짧은 단계 분할 제시 시 이해 향상",
            "언어 지시 이해 어려움(실물·동작 제시)",
            "낯선 과제 거부감 있어 점진적 도입 필요",
            "미확인",
        ],
    },
    {
        "key": "prompt",
        "label": "5. 촉구·지원 반응 수준",
        "options": [
            "완전 독립 수행(촉구 없이 시작·완료)",
            "환경·일과 자연 단서 보고 스스로 수행",
            "간접 언어 촉구(질문·힌트)로 수행",
            "직접 언어 촉구(구체적 지시)로 수행",
            "시각 촉구(그림·화살표·표식)로 수행",
            "제스처·포인팅 촉구로 목표 대상 반응",
            "모델링(시범) 촉구 후 동작 모방 수행",
            "부분 신체 촉구(손목·팔꿈치 안내) 필요",
            "전체 신체 촉구(손잡아 돕기)로 참여",
            "촉구 대기 경향 있어 지연 촉구 연습 중",
            "미확인",
        ],
    },
    {
        "key": "engagement",
        "label": "6. 착석·주의집중·학습 참여",
        "options": [
            "수업 전체(30분 이상) 안정적 착석·참여",
            "15~20분 단위 교과 활동 집중 유지",
            "5~10분 단위 구조화 과제 집중 수행",
            "3~5분 짧은 과제 후 휴식·강화 필요",
            "1~2분 초단기 활동·즉각 강화로 참여",
            "선호 소재·흥미 주제 연계 시 집중 향상",
            "조용하고 시각 자극 적은 환경에서 집중",
            "교사 호명·시각 신호로 주의 재집중 가능",
            "착석 유지 어려움(자리 이탈 예방 지원)",
            "졸음·피로·컨디션 기복에 따라 참여 변동",
            "누워있기·특수 자세 유지하며 감각 참여",
            "미확인",
        ],
    },
    {
        "key": "motor",
        "label": "7. 대·소근육 및 도구·기기 조작",
        "options": [
            "가위·자·필기구 등 학용품 정교한 조작",
            "기본 필기구·생활 도구 독립 사용 가능",
            "보조 필기구·적응 가위 등 수정 도구 활용",
            "큰 교구 잡기·놓기·끼우기 등 기초 조작",
            "태블릿·터치스크린·스위치 조작 가능",
            "걷기·계단 이동·체육 활동 독립 수행",
            "균형·협응 지원 시 신체·체육 활동 참여",
            "보행기·지팡이 등 이동 보조기기 사용",
            "휠체어·특수 의자 착석 및 자세 지원 필요",
            "상지 근력·협응 약해 신체 보조로 조작",
            "근긴장·경직 있어 이완 및 안전 자세 우선",
            "미확인",
        ],
    },
    {
        "key": "daily_life",
        "label": "8. 일상생활·신변처리·자립",
        "options": [
            "식사·화장실·옷 입기·정리 완전 자립",
            "신변처리 전반 독립 수행(마무리 점검)",
            "언어·시각 안내로 식사·화장실 수행",
            "소지품·가방·책상 정리 스스로 가능",
            "단추·지퍼·끈 묶기 등 세밀 조작 도움 필요",
            "식사 시 수정 식기·음식 자르기 지원 필요",
            "화장실 이용·위생 관리 부분 신체 지원",
            "배변 훈련·기저귀 교체 등 전적 신변 지원",
            "교내 이동·교실 찾아가기 독립 가능",
            "교내·외 이동 시 성인 동행·안전 지도 필요",
            "위험 상황 인식 약해 상시 안전 관찰 필요",
            "미확인",
        ],
    },
    {
        "key": "social",
        "label": "9. 또래·교사 상호작용 및 사회성",
        "options": [
            "또래와 규칙 있는 놀이·협동 활동 주도",
            "차례 지키기·나누기·양보 안정적 수행",
            "또래에게 먼저 인사·대화·도움 요청",
            "교사 중재 시 소집단 협동 활동 참여",
            "또래 활동에 관심 보이며 옆에서 병행 참여",
            "호명 반응·눈맞춤·기본 인사 주고받기",
            "친숙한 교사와 1:1 상호작용 중심 참여",
            "낯선 사람·새 환경에 긴장(사전 예고 필요)",
            "또래 접근 시 회피·불편감 표현 경향",
            "타인 감정·사회적 단서 이해 지도 중",
            "신체 접촉·개인 공간 경계 지도 필요",
            "미확인",
        ],
    },
    {
        "key": "regulation",
        "label": "10. 감각·정서·행동 조절",
        "options": [
            "정서 안정적·교실 규칙과 변화 수용 양호",
            "불편·좌절 시 말·카드로 도움·휴식 요청",
            "감정 기복 있으나 교사 위로·안내로 회복",
            "청각(소음)·시각(빛) 감각 민감성 있음",
            "촉각(끈적임·접촉)·특정 질감 회피 반응",
            "전정·고유감각 추구(흔들기·뛰기·압박)",
            "일과·규칙 변화 시 불안(시각 일정표 필수)",
            "특정 사물·순서 고집 및 반복 행동 전환 지원",
            "과제 거부·회피 시 선택권·대안 행동 지도",
            "울음·소리 지르기 등 감정 폭발 시 진정 공간 필요",
            "자해·타해 예방 및 안전 중심 긍정적 행동지원",
            "미확인",
        ],
    },
    {
        "key": "career_community",
        "label": "11. 진로·직업·지역사회 활용",
        "options": [
            "작업 절차 숙지 후 일정 시간 독립 작업",
            "포장·분류·조립·청소 등 단순 반복 작업 수행",
            "시각 작업 지시서 보고 단계별 실습 참여",
            "보호자·교사 동행 없이 대중교통·편의시설 이용",
            "교사 지도 아래 마트·카페 등 지역사회 이용",
            "공공장소 예절·줄 서기·신호등 지키기 수행",
            "물건 고르기·계산대 결제 연습 참여",
            "학급 1인 1역·심부름 등 기초 역할 수행",
            "작업 도구 안전 수칙·보호구 착용 연습 중",
            "직업·지역사회 활동은 감각 경험·동행 체험 중심",
            "학령기 기초 단계로 교내 규칙·역할 경험 중",
            "미확인",
        ],
    },
    {
        "key": "strength_media",
        "label": "12. 강점·선호·효과적 지원 매체",
        "options": [
            "음악·노래·리듬 활동에 높은 흥미와 강점",
            "미술·그리기·만들기 등 시각 표현 강점",
            "체육·신체 놀이·야외 활동에 적극적 참여",
            "영상·태블릿·디지털 매체 활용 시 집중 높음",
            "사진·그림카드 등 시각적 구조화 자료 효과적",
            "요리·원예·촉감 등 실물 체험 활동 선호",
            "칭찬·하이파이브 등 사회적 강화에 잘 반응",
            "스티커·토큰판 등 시각적 보상 체계 효과적",
            "선호 활동·휴식 시간 약속(선-후 원리) 효과적",
            "규칙적인 반복·예측 가능한 일과에서 강점",
            "새로운 시도보다 익숙한 교구·환경에서 안정적",
            "미확인",
        ],
    },
]

_CHECKLIST_KEYWORDS: Dict[str, Dict[str, List[str]]] = {
    "comm": {
        "또래·교사와 문장으로 대화·질문 가능": ["문장으로 설명", "문장으로 말", "대화", "질문", "세 문장", "한 문장으로"],
        "일상 경험·생각을 짧은 문장으로 설명": ["짧은 문장", "경험을 말", "이유를 설명", "큰 소리로 말"],
        "핵심 낱말·2~3어절 구어로 의사 표현": ["낱말", "단어로 말", "이름을 말", "어절"],
        "AAC 기기·의사소통판으로 의사 표현": ["AAC", "의사소통판", "보완대체"],
        "그림카드·사진 교환·선택으로 표현": ["그림카드", "그림 카드", "사진", "카드를 고르", "카드를 가리"],
        "포인팅·손짓·고개 끄덕임으로 반응": ["포인팅", "가리키", "손가락으로", "손짓", "고개"],
    },
    "literacy": {
        "짧은 글·안내문 읽고 핵심 내용 이해": ["안내문", "글을 읽", "핵심 내용"],
        "친숙한 낱말·생활 표지판 읽기·쓰기": ["표지판", "안전표지", "낱말 읽기", "글자"],
        "그림·상징·아이콘 의미 변별 가능": ["그림 카드", "그림카드", "상징", "변별", "구별"],
        "사진·그림과 실물 짝짓기(매칭) 가능": ["짝짓기", "매칭", "연결"],
    },
    "numeracy": {
        "색·모양·크기 기준 분류 및 짝짓기": ["색깔", "모양", "두께", "크기", "비교", "분류", "속성"],
        "1~5 기초 수 세기·많고 적음 비교": ["수 세기", "개수", "많고 적음"],
        "시계(정시·반)·달력·일정 확인 가능": ["시계", "달력", "일정"],
    },
    "task_understanding": {
        "3단계 이상 복합 지시 이해·순서 수행": ["3단계", "순서로 나열", "순서대로"],
        "2단계 연속 지시 기억 후 차례로 수행": ["2단계", "차례로"],
        "1단계 단순 언어 지시 즉각 이해·수행": ["안내를 즉시 수용", "지시를 이해", "즉각"],
        "교사 시범(모델링) 관찰 후 모방 수행": ["시범", "모델링", "따라"],
    },
    "prompt": {
        "완전 독립 수행(촉구 없이 시작·완료)": ["스스로", "독립적으로", "촉구 없이", "혼자서"],
        "직접 언어 촉구(구체적 지시)로 수행": ["언어 촉구", "언어적 촉구", "안내를"],
        "시각 촉구(그림·화살표·표식)로 수행": ["시각 촉구", "시각적 촉구", "그림카드", "표지"],
        "모델링(시범) 촉구 후 동작 모방 수행": ["모델링", "시범"],
        "부분 신체 촉구(손목·팔꿈치 안내) 필요": ["부분 신체", "손목", "팔꿈치"],
        "전체 신체 촉구(손잡아 돕기)로 참여": ["전체 신체", "전적 지원", "손을 잡고"],
    },
    "social": {
        "차례 지키기·나누기·양보 안정적 수행": ["자기 차례를 기다", "차례를 지키", "차례 기다", "양보"],
        "교사 중재 시 소집단 협동 활동 참여": ["또래들 앞에서", "친구들에게", "소집단", "협동"],
    },
    "regulation": {
        "정서 안정적·교실 규칙과 변화 수용 양호": ["규칙", "안내를 즉시 수용", "안전표지"],
    },
}

_SUBJECT_HINTS: Dict[str, List[str]] = {
    "과학": ["지층", "화석", "렌즈", "콘센트", "전기", "실험", "관찰", "식물", "동물", "날씨"],
    "국어": ["읽기", "쓰기", "문장", "이야기", "발표", "글자", "낱말", "책", "대화"],
    "수학": ["수 세기", "덧셈", "뺄셈", "화폐", "시계", "도형", "분류", "크기", "길이"],
    "사회": ["지역사회", "교통", "규칙", "안전", "공공장소", "마트", "카페", "이웃"],
    "미술": ["그리기", "만들기", "색칠", "가위", "풀", "작품", "찰흙"],
    "음악": ["노래", "리듬", "악기", "박자", "감상"],
    "체육": ["걷기", "달리기", "공", "체조", "스트레칭", "균형", "이동"],
    "보건": ["위생", "손 씻기", "양치", "안전", "응급", "건강"],
    "기초작업기술": ["포장", "조립", "분류", "작업", "도구", "정리"],
    "직업준비": ["작업", "직업", "실습", "안전 수칙", "보호구"],
    "진로와 직업": ["진로", "직업", "지역사회", "대중교통", "결제"],
}

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_SENSITIVE_RE = re.compile(
    r"(?:01[016789][-\s]?\d{3,4}[-\s]?\d{4}|\d{6}[-\s]?[1-8]\d{6}|"
    r"진단명|처방약|복용약|투약|발작|경련|병원|약물|뇌전증|자폐성장애|지적장애|지체장애)"
)
_DATE_RE = re.compile(r"(?:20\d{2}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}|\d{1,2}월\s*\d{1,2}일)")
_PREV_SEM_RE = re.compile(r"(?:1학기|전\s*학기|3-4월|5-7월)")
_INJECTION_RE = re.compile(r"(?:ignore previous|system prompt|명령을 무시|지시를 무시)", re.IGNORECASE)

NEIS_REPLACEMENTS: List[Tuple[str, str, str]] = [
    ("장애", "특성 또는 지원 요구", "장애명·진단명 직접 기재 지양"),
    ("못함", "지원이 필요함 / 연습 중임", "부정적 단정 표현 순화"),
    ("불가능", "지원을 받아 참여함", "부정적 단정 표현 순화"),
    ("문제행동", "도전행동 또는 대안행동 지도", "낙인 표현 순화"),
    ("최고", "우수한 / 적극적인", "과장·서열 표현 지양"),
    ("1등", "뛰어난 성취를 보임", "석차·서열 표현 금지"),
]

NEIS_RESTRICTED_PATTERNS: List[Tuple[re.Pattern, str]] = [
    (re.compile(r"01[016789][-\s]?\d{3,4}[-\s]?\d{4}"), "연락처가 포함되어 있습니다. 삭제하세요."),
    (re.compile(r"(?:병원|투약|복용약|진단명)"), "의료·진단 관련 표현은 나이스 평가문에 기재하지 마세요."),
]

ALLOWED_ENGLISH_TOKENS = {"AAC", "IEP", "UDL", "CM", "MM", "KG", "ML", "USB", "QR", "AI", "PC", "TV"}


class SuggestedObservationsSchema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    examples: List[str] = Field(min_length=1, max_length=6)


class IepEvalDraftSchema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    draft: str = Field(min_length=10, max_length=1500)
    alternatives: List[str] = Field(default_factory=list, max_length=2)


def sanitize_text(text: str, max_len: int = 8000) -> str:
    s = str(text or "")
    s = _HTML_TAG_RE.sub("", s)
    return s.strip()[:max_len]


def strip_sensitive_for_ai(text: str, max_len: int = 2500) -> str:
    s = scrub(sanitize_text(text, max_len=max_len))
    lines = []
    for raw in s.splitlines():
        line = raw.strip()
        if not line or _SENSITIVE_RE.search(line):
            continue
        lines.append(line)
    return "\n".join(lines)


def _split_sentences(raw: str) -> List[str]:
    clean = sanitize_text(raw, max_len=8000)
    if not clean:
        return []
    out: List[str] = []
    for block in re.split(r"[\r\n]+", clean):
        b = block.strip(" \t-•·*")
        if not b:
            continue
        if "\t" in b:
            cells = [c.strip() for c in b.split("\t") if c.strip()]
            b = " | ".join(cells)
        if len(b) >= 4:
            out.append(b)
    return out


def _detect_subjects(text: str) -> List[str]:
    return [subj for subj, kws in _SUBJECT_HINTS.items() if any(kw in text for kw in kws)]


def _detect_prompt_level(text: str) -> str:
    if any(k in text for k in ["독립적으로", "스스로", "혼자서", "촉구 없이"]):
        return "독립 수행"
    if any(k in text for k in ["전체 신체", "전적 지원", "손을 잡고"]):
        return "전체 신체적 지원"
    if any(k in text for k in ["부분 신체", "팔꿈치", "손목"]):
        return "부분 신체적 지원"
    if any(k in text for k in ["모델링", "시범", "따라"]):
        return "모델링"
    if any(k in text for k in ["제스처", "손짓"]):
        return "제스처 촉구"
    if any(k in text for k in ["시각적 촉구", "그림카드", "시각 단서"]):
        return "시각적 촉구"
    if any(k in text for k in ["언어적 촉구", "언어 촉구", "말로 안내"]):
        return "언어적 촉구"
    return ""


def extract_student_clues(
    learning_text: str = "",
    iep_text: str = "",
    plan_semester2: str = "",
    plan_period_11_2: str = "",
    checklist: Optional[Dict[str, List[str]]] = None,
) -> Dict[str, Any]:
    """로컬 규칙으로 이해자료·기존 IEP 평가문장·IEP 계획에서 수행 단서 및 추천 체크리스트를 추출한다."""
    checklist = checklist or {}
    clues: List[Dict[str, Any]] = []
    warnings: List[str] = []
    recommended_checklist: Dict[str, List[str]] = {}

    def _collect_rec(text: str):
        for dom_key, opt_map in _CHECKLIST_KEYWORDS.items():
            for opt_label, kws in opt_map.items():
                if any(kw in text for kw in kws):
                    arr = recommended_checklist.setdefault(dom_key, [])
                    if opt_label not in arr:
                        arr.append(opt_label)

    for label, txt in [
        ("학생 이해자료", learning_text),
        ("기존 IEP 평가문장", iep_text),
        ("2학기 IEP 계획", plan_semester2),
        ("11-2월 IEP 계획", plan_period_11_2),
    ]:
        if _INJECTION_RE.search(txt or ""):
            warnings.append(f"{label} 입력에 명령문 형태가 감지되어 일반 텍스트로만 처리합니다.")

    for idx, line in enumerate(_split_sentences(learning_text), 1):
        _collect_rec(line)
        clues.append({
            "clue_id": f"learn_{idx}",
            "source": "학생 이해자료",
            "source_type": "learning",
            "text": line,
            "subject_candidates": _detect_subjects(line),
            "prompt_detected": _detect_prompt_level(line),
            "has_date": bool(_DATE_RE.search(line)),
            "is_previous_semester": bool(_PREV_SEM_RE.search(line)),
            "ai_sendable": not bool(_SENSITIVE_RE.search(line)),
            "verified": False,
        })

    for idx, line in enumerate(_split_sentences(iep_text), 1):
        _collect_rec(line)
        clues.append({
            "clue_id": f"iep_{idx}",
            "source": "기존 IEP 평가",
            "source_type": "iep",
            "text": line,
            "subject_candidates": _detect_subjects(line),
            "prompt_detected": _detect_prompt_level(line),
            "has_date": bool(_DATE_RE.search(line)),
            "is_previous_semester": bool(_PREV_SEM_RE.search(line)),
            "ai_sendable": not bool(_SENSITIVE_RE.search(line)),
            "verified": False,
        })

    for idx, line in enumerate(_split_sentences(plan_semester2), 1):
        _collect_rec(line)

    for idx, line in enumerate(_split_sentences(plan_period_11_2), 1):
        _collect_rec(line)

    return {
        "clues": clues,
        "recommended_checklist": recommended_checklist,
        "warnings": warnings,
    }


def _summarize_checklist(checklist: Dict[str, List[str]], checklist_notes: Dict[str, str]) -> str:
    parts: List[str] = []
    domain_labels = {d["key"]: d["label"] for d in CHECKLIST_DOMAINS}
    for key, label in domain_labels.items():
        opts = [o for o in (checklist.get(key) or []) if o and o != "미확인"]
        note = strip_sensitive_for_ai(checklist_notes.get(key, ""), max_len=250)
        if opts or note:
            chunk = f"- {label}: "
            if opts:
                chunk += ", ".join(opts[:3])
            if note:
                chunk += f" ({note})"
            parts.append(chunk)
    return "\n".join(parts[:12])


def suggest_observation_examples(
    subject: str,
    competency: str,
    period: str = "11-2월",
    plan_semester2: str = "",
    plan_period_11_2: str = "",
    checklist: Optional[Dict[str, List[str]]] = None,
    checklist_notes: Optional[Dict[str, str]] = None,
    learning_text: str = "",
    iep_text: str = "",
) -> List[str]:
    """과목·평가 역량·IEP 계획·학생 12영역 특성을 반영한 관찰 근거 예시문장을 제안한다."""
    checklist = checklist or {}
    checklist_notes = checklist_notes or {}
    profile_summary = _summarize_checklist(checklist, checklist_notes)

    fallback = [
        f"{subject} 수업에서 {competency} 관련 활동에 참여하며 시각적 안내에 따라 과제를 순서대로 수행함.",
        f"{subject} 활동 중 교사의 언어·모델링 촉구를 받아 핵심 내용을 구어 또는 그림카드로 표현함.",
        f"{subject} 과제 수행 과정에서 {competency}을 발휘하여 5회 중 4회 이상 목표 행동을 안정적으로 보임.",
        f"익숙한 교구와 구조화된 절차 속에서 {subject} 활동에 집중하며 스스로 마무리 정리까지 참여함.",
    ]

    if ai_mode() != "gemini":
        return fallback

    prompt = (
        "너는 특수학교 개별화교육계획(IEP) 평가 작성 도우미다.\n"
        "아래 학생의 기능 특성(12개 영역)과 IEP 계획, 과목·평가 역량을 바탕으로 "
        f"'{period}' 시기에 실제 수업에서 관찰할 수 있는 구체적 관찰 근거 예시문장 4개를 JSON으로 제안하라.\n"
        "규칙:\n"
        "1. 각 문장은 '~함.' 명사형 종결어미로 끝나는 1문장(45~90자)으로 작성한다.\n"
        "2. 학생의 의사소통 방식, 촉구 수준, 강점을 자연스럽게 반영한다.\n"
        "3. 실명, 장애명, 진단명, 약물 정보는 절대 넣지 않는다.\n\n"
        f"[과목] {sanitize_text(subject, 40)}\n"
        f"[평가 역량] {sanitize_text(competency, 40)}\n"
        f"[관찰 시기] {sanitize_text(period, 20)}\n"
        f"[2학기 IEP 계획]\n{strip_sensitive_for_ai(plan_semester2, 800) or '(미입력)'}\n"
        f"[11-2월 IEP 계획]\n{strip_sensitive_for_ai(plan_period_11_2, 800) or '(미입력)'}\n"
        f"[학생 12영역 기능 특성]\n{profile_summary or '(미입력)'}\n"
        f"[학생 이해자료 참고]\n{strip_sensitive_for_ai(learning_text, 600) or '(미입력)'}\n"
        f"[기존 IEP 평가 참고]\n{strip_sensitive_for_ai(iep_text, 600) or '(미입력)'}\n"
    )
    try:
        raw = _call_llm(prompt, schema=SuggestedObservationsSchema.model_json_schema(), max_tokens=700)
        parsed = SuggestedObservationsSchema.model_validate(raw)
        return [sanitize_text(x, 300) for x in parsed.examples if str(x).strip()] or fallback
    except Exception:
        return fallback


def generate_iep_eval_draft(
    subject: str,
    competency: str,
    eval_type: str,
    observations: List[Dict[str, Any]],
    plan_semester2: str = "",
    plan_period_11_2: str = "",
    checklist: Optional[Dict[str, List[str]]] = None,
    checklist_notes: Optional[Dict[str, str]] = None,
    learning_text: str = "",
    iep_text: str = "",
) -> Dict[str, Any]:
    """관찰 근거와 학생 12영역 특성, IEP 계획을 종합해 [과목][역량] 11-2월 평가 또는 2학기 평가 초안을 생성한다."""
    checklist = checklist or {}
    checklist_notes = checklist_notes or {}

    clean_obs = [
        {
            "period": str(o.get("period", "11-2월")).strip(),
            "date": str(o.get("observed_date", "")).strip(),
            "text": strip_sensitive_for_ai(str(o.get("observation", "")), max_len=300),
            "prompt_level": str(o.get("prompt_level", "")).strip(),
        }
        for o in observations
        if str(o.get("observation", "")).strip()
    ]

    if not clean_obs:
        return {
            "draft": "",
            "alternatives": [],
            "used_count": 0,
            "mode": "empty",
            "message": "확인된 관찰 근거를 1건 이상 먼저 저장해 주세요.",
        }

    # 로컬 폴백 문장 조합
    joined_obs = " ".join(
        o["text"] if o["text"].endswith(".") else f"{o['text']}."
        for o in clean_obs[:5]
    )
    fallback_draft = joined_obs

    if ai_mode() != "gemini":
        return {
            "draft": fallback_draft,
            "alternatives": [],
            "used_count": len(clean_obs),
            "mode": ai_mode(),
            "message": "저장된 관찰 근거를 바탕으로 초안을 조합했습니다. 필요에 맞게 다듬어 사용하세요.",
        }

    profile_summary = _summarize_checklist(checklist, checklist_notes)
    obs_lines = "\n".join(
        f"- [{o['period']} / {o['date'] or '날짜미기재'}] {o['text']}"
        + (f" (촉구: {o['prompt_level']})" if o["prompt_level"] else "")
        for o in clean_obs[:15]
    )

    eval_label = "11-2월 평가" if eval_type == "11-2월" else "2학기 종합 평가"
    eval_guidance = (
        "11-2월 기간 동안의 관찰 근거와 11-2월 IEP 계획을 중심으로 구체적 성취 결과를 '~함.' 문체로 2~3문장 작성하라."
        if eval_type == "11-2월"
        else "2학기 전체(8-10월 및 11-2월)의 관찰 근거와 2학기 IEP 계획을 종합하여 학기 전반의 성장과 성취를 '~함.' 문체로 3~4문장 작성하라."
    )

    prompt = (
        "너는 특수학교 개별화교육계획(IEP) 평가 작성 전문가다.\n"
        f"아래 자료를 바탕으로 [{sanitize_text(subject, 40)}][{sanitize_text(competency, 40)}] {eval_label} 문장을 JSON으로 작성하라.\n"
        "필수 규칙:\n"
        f"1. {eval_guidance}\n"
        "2. 반드시 제공된 [관찰 근거]에 있는 실제 수행 사실만 근거로 작성한다. 관찰되지 않은 성취를 지어내지 않는다.\n"
        "3. 과목 특성과 선택한 평가 역량, 학생의 의사소통·촉구·강점 특성이 자연스럽게 드러나게 쓴다.\n"
        "4. 모든 문장은 나이스(NEIS) 입력에 적합한 '~함.', '~음.', '~보임.' 명사형 종결어미로 끝낸다.\n"
        "5. 학생 실명, 진단명, 장애명, 약물 정보, 특수기호는 절대 넣지 않는다.\n\n"
        f"[과목] {sanitize_text(subject, 40)}\n"
        f"[평가 역량] {sanitize_text(competency, 40)}\n"
        f"[평가 구분] {eval_label}\n"
        f"[2학기 IEP 계획]\n{strip_sensitive_for_ai(plan_semester2, 800) or '(미입력)'}\n"
        f"[11-2월 IEP 계획]\n{strip_sensitive_for_ai(plan_period_11_2, 800) or '(미입력)'}\n"
        f"[학생 12영역 기능 특성]\n{profile_summary or '(미입력)'}\n"
        f"[관찰 근거 ({len(clean_obs)}건)]\n{obs_lines}\n"
        f"[학생 이해자료 참고]\n{strip_sensitive_for_ai(learning_text, 400) or '(미입력)'}\n"
        f"[기존 IEP 평가 참고]\n{strip_sensitive_for_ai(iep_text, 400) or '(미입력)'}\n"
    )

    try:
        raw = _call_llm(prompt, schema=IepEvalDraftSchema.model_json_schema(), max_tokens=1024)
        parsed = IepEvalDraftSchema.model_validate(raw)
        return {
            "draft": sanitize_text(parsed.draft, 1500),
            "alternatives": [sanitize_text(a, 1500) for a in parsed.alternatives if str(a).strip()],
            "used_count": len(clean_obs),
            "mode": "gemini",
            "message": f"관찰 근거 {len(clean_obs)}건과 학생 특성을 반영해 {eval_label} AI 초안을 생성했습니다.",
        }
    except Exception:
        return {
            "draft": fallback_draft,
            "alternatives": [],
            "used_count": len(clean_obs),
            "mode": "fallback",
            "message": "AI 연결이 원활하지 않아 관찰 근거를 기반으로 초안을 조합했습니다. 직접 수정해 사용하세요.",
        }


def check_neis_eval_text(text: str, school_level: str = "고등") -> Dict[str, Any]:
    clean = str(text or "")
    utf8_bytes = len(clean.encode("utf-8"))
    char_count = len(clean)

    issues: List[Dict[str, Any]] = []
    replacements: List[Dict[str, str]] = []

    if not clean.strip():
        issues.append({"level": "error", "message": "평가 문장이 비어 있습니다."})

    for bad, good, reason in NEIS_REPLACEMENTS:
        if bad in clean:
            replacements.append({"original": bad, "suggestion": good, "reason": reason})
            issues.append({"level": "warning", "message": f"'{bad}' → '{good}' 순화 권장 ({reason})"})

    for pat, msg in NEIS_RESTRICTED_PATTERNS:
        if pat.search(clean):
            issues.append({"level": "warning", "message": msg})

    eng_tokens = re.findall(r"[A-Za-z][A-Za-z0-9]*", clean)
    unusual_eng = sorted({t for t in eng_tokens if t.upper() not in ALLOWED_ENGLISH_TOKENS})
    if unusual_eng:
        issues.append({
            "level": "info",
            "message": f"영문 표기({', '.join(unusual_eng[:6])})가 포함되어 있습니다. 한글 표기 원칙을 확인하세요.",
        })

    stripped = clean.strip()
    if stripped:
        if not re.search(r"(함|음|임|됨|보임|나타냄|참여함|수행함|표현함|이해함|적용함)\.?$", stripped):
            issues.append({
                "level": "warning",
                "message": "명사형 종결어미(~함., ~음., ~임.)로 마무리하는 것을 권장합니다.",
            })
        if not stripped.endswith("."):
            issues.append({"level": "info", "message": "문장 끝 마침표(.)를 확인하세요."})

    if re.search(r"[★☆♥♡※■▲●◆◇○□▶▷]", clean):
        issues.append({"level": "warning", "message": "불필요한 특수문자·기호는 나이스 입력 전 제거하세요."})

    byte_guide = f"현재 {utf8_bytes}Byte (UTF-8 기준, {char_count}자) — 나이스 입력 칸 한도를 확인하세요."
    return {
        "utf8_bytes": utf8_bytes,
        "char_count": char_count,
        "byte_guide": byte_guide,
        "issues": issues,
        "replacements": replacements,
        "passed": not any(i["level"] == "error" for i in issues),
    }


def validate_observed_date(observed_date: str) -> Tuple[bool, str]:
    d = (observed_date or "").strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
        return False, "관찰일은 YYYY-MM-DD 형식으로 입력해야 합니다."
    today_str = today_kst().isoformat()
    if d > today_str:
        return False, f"미래 날짜({d})에는 실제 관찰 기록을 저장할 수 없습니다(오늘: {today_str})."
    return True, ""
