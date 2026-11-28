# PLAN — 개별화교육계획(IEP) 운영 앱

Codex가 위에서부터 차례로 끝까지 진행한다. 칸을 지우며(`[x]`) 진행하고, 단계마다 로컬 커밋 + `WORKLOG.md` 3줄.
규칙: `../ges-common/AGENTS.md` → `AGENTS.md`. 막히면 그 단계에 `> 막힘: …`을 적고 다음 단계로 간다(사용자 일만 남기고 끝까지).

## 0. 준비
- [ ] `../ges-common/AGENTS.md`, `AGENTS.md`, `../ges-common/docs/*.md` 읽기
- [ ] 명령은 WSL에서 실행한다: PowerShell이면 `wsl.exe -e bash -lc "cd ~/projects/ges-iep && <명령>"` (UNC 경로에서 npm·python을 직접 돌리지 않는다)
- [ ] `git init`, `.gitignore`(이미 있음) 확인, 첫 커밋
- [ ] 사용자 확인(한 번에 묻기): ① 이 앱 전용 빈 Google 시트 URL(서비스 계정에 편집 공유됨) ② `backend/.env` 만들기 허락 — `.env.example`을 바탕으로 PBSTeam `backend/.env`·`service_account.json`에서 서비스 계정·Gemini 값을 복사하고, `ACCOUNTS_SHEET_URL`=PBSTeam의 `SHEET_URL`, `SHEET_URL`=①, `AUTH_SECRET`=새 무작위값. 값은 출력하지 않는다.
  답이 오기 전에는 시트 없이 할 수 있는 1~2단계를 먼저 한다.

## 1. 바탕 옮기기(PBSTeam → 이 저장소, 공통 2장 '재사용 지도')
- [ ] **안전장치 먼저**: PBSTeam `core/config.py`에는 운영 시트 주소가 `SHEET_URL`·`PW_SHEET_URL` 기본값으로 박혀 있다. 복사할 때 **기본값을 모두 지우고 환경변수에서만** 읽게 하고(`PW_SHEET_URL`·`DAILY_LOG_SHEET`·`GAS_WEB_APP_URL`·`LOCAL_LLM_*`는 삭제), `SHEET_URL`이 비었거나 `ACCOUNTS_SHEET_URL`과 같으면 시작을 멈추게 하는 테스트를 넣는다. 계정 시트에는 쓰기 함수를 만들지 않는다.
- [ ] 백엔드: 설정·시간·시트 연결·재시도·캐시·감사 로그·로그인(계정 **읽기 전용**, 재해시 쓰기 없음)·권한 범위·AI 호출(`_call_llm`·가명·`tidy_document`·`cap_sections`)
- [ ] 프런트: AppShell(이 앱 메뉴로 비움)·AuthProvider·로그인 화면·globals.css·lib/api.ts·PrintGuard·SectionSheet/Inp/Area/BankArea/SentencePicker·AIBox·인쇄 미리보기(A4 쪽수)·lib/hwpx.ts + public/hwpx-base
- [ ] 루트 `vercel.json`(icn1), requirements(설치 크기 확인), `dev.sh`(백엔드 8001·프런트 3001 — PBSTeam과 동시 실행 가능하게)
- [ ] 행동지원 기능·PBSTeam 전용 탭 이름은 남기지 않는다. 학생 이름 관련 코드(별칭·실명 대응)는 빼고 학생코드만.
- [ ] 테스트: 로그인(가짜 Users)·권한 범위·AI 가명/자르기·HWPX 생성 최소 1개씩. 빌드·린트 통과.

## 2. 자료 분석(한 번만, 공통 3장 규칙)
- [ ] 원자료 복사: PowerShell로 `G:\내 드라이브\1010_경은학교개별화교육계획IEP운영앱` → `\\wsl.localhost\Ubuntu\home\koris\data\ges-raw\1010\`(저장소 밖, 읽기만, G 드라이브는 건드리지 않음)
- [ ] `scripts/research/`에 로컬 스크립트(.venv: python-hwpx 없으면 zip+xml, pypdf, openpyxl)를 만들어 **이름을 지운 구조·집계만** 출력. 에이전트는 원문을 직접 열지 않는다. 사람 이름 패턴이 출력에 보이면 멈추고 고친다.
- [ ] **핵심 자료 3개 먼저**(공개 자료, 직접 읽어도 됨): 국립특수교육원 관련 서식 hwp 2개 + 대구 가이드북 pdf(해시 이름 파일과 같은 파일). → `docs/research/서식_국립특수교육원.md`(IEP 서식 칸 이름·순서·작성 예시 모양), `docs/research/가이드북_요점.md`(수립·평가 절차, 현행수준·목표·평가 작성 원칙, 일상생활 영역 관련 내용).
- [ ] 결과(이름·학생코드 없음):
   - `docs/research/일상생활5영역.md`: 의사소통·자립생활·신체활동·여가활동·생활적응 영역별 하위 내용·목표 예시 범위(가이드북·목표문장 150개·도교육청 Q&A에서, 수준 낮음~높음 3단계로).
   - `docs/research/목표문장.md`: 목표문장 150개·학교 계획안의 문장 모양(조건-행동-기준) 일반화 → 영역별 예시 문장 은행 1차본. `참고시트_구조.md`의 칸별 문장 모양과 맞춘다.
   - `docs/research/운영일정.md`: 도교육청 2026 운영 안내·Q&A의 기한과 나이스 입력 칸(글자 수 제한 포함, 근거 조항은 '확인 필요').
- [ ] PBSTeam 일반화 자료 참고: `../ges-common/docs/경은학교_학생집단특성_PBST요약.md`, PBSTeam `profileBank.ts`(학습·생활·건강 수준 문장 범위)

## 3. 기능 만들기(`AGENTS.md` '핵심 기능' 순서)
- [ ] 메뉴: 학생 → IEP(5영역 × `AGENTS.md` 순환표 12단계, 순서 그대로) → 모니터링 → 인쇄·나이스 → 현황판. 영역·기간 목록은 상수 한 곳.
- [ ] 문서마다: 학교 양식 그대로의 입력 표 + 예시 문장 고르기 + AI 초안(먼저 보여 주고 반영) + 미리보기(A4 쪽수) + 인쇄·HWPX 저장 + 시트 저장.
- [ ] 학생은 4자리 학생코드만. 가짜 학생코드(예: 9001~9012)로 개발·테스트.
- [ ] 기능마다 테스트 1개 이상, 화면은 브라우저로 열어 콘솔 오류 확인.

## 4. 예시 문장 은행(AI와 같은 모양)
- [ ] AI 초안을 **5영역 × 12단계 칸마다**, **가짜 학생 특성** 12가지 이상(학생집단특성 요약의 수준 범위를 고르게: 문장 이해~문자 인식 어려움, 구어~AAC·몸짓, 초등~전공과)으로 문서마다 2번 이상 만든다(실제 학생 자료는 보내지 않는다).
- [ ] 2단계 `문장모양` 1차본과 AI 결과를 합쳐 문서·칸별 은행(`docBank.ts` 모양, 그룹 3~4개 × 문장 4~6개, '~함', 60자 안팎, ○○ 자리) 완성.
- [ ] 예시만 골라 쓴 문서와 AI 초안 문서를 나란히 인쇄 미리보기로 비교해 모양·분량이 비슷한지 확인.

## 5. 1쪽·품질 점검
- [ ] AI 문서 전부: 가짜 학생 5명 × 문서별 초안 → 인쇄 미리보기 쪽수 = 1(넘으면 `PAGE_LINES` 조정). 표로 `WORKLOG.md`에 남긴다.
- [ ] 빈 칸 지어내기·통계 표기·모델명 꼬리말·사람 이름 없음 확인.

## 6. 마무리(사용자 일 목록 만들기)
- [ ] `README.md`: 로컬 실행, 환경변수, 시트 탭 구조, 배포 순서.
- [ ] 사용자에게 남길 일(묻지 않고 적기만): GitHub 비공개 저장소 만들기·push, Vercel 새 프로젝트(루트 그대로, 환경변수 넣기, 지역 icn1), 도메인, 운영 시트 공유.
