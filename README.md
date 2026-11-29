# 경은학교 개별화교육계획 운영 앱

2026 평가 도우미에서 학생코드별로 계획과 관찰 근거를 입력하고 11-2월 평가와 2학기 평가를 작성한다. 교사가 검토·수정한 문장을 저장하고 나이스에 붙여넣는다. 2027년 일상생활 5영역 확장은 [ROADMAP.md](ROADMAP.md)에 정리했다.

## 로컬 실행

Python 3.12와 Node.js를 사용한다. WSL에서는 저장소 안에서 실행한다.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/app/requirements.txt
npm --prefix frontend ci
./dev.sh
```

화면은 `http://localhost:3001`, 백엔드는 `http://127.0.0.1:8001`에서 실행한다. 로컬 시작에도 서로 다른 두 시트 주소와 앱 전용 서명키가 필요하다. 운영 데이터 없이 가상 계정과 시트로 검증하려면 아래 테스트 절차를 사용한다. 로그인에 성공하면 IEP 데이터 시트에 감사 기록을 남긴다.

## 서버 환경 설정

로컬 설정은 `/home/koris/projects/ges-iep/backend/.env`에 넣는다. 파일이 없으면 서버에서 [backend/.env.example](backend/.env.example)을 복사해 채운다. 배포 환경에서는 같은 값을 서버 비밀 환경변수에 등록한다. 환경 파일과 서비스 계정 JSON은 Git에 추가하지 않는다.

| 이름 | 값 |
|---|---|
| `SHEET_URL` | 이 앱 전용 시트 주소. 시범 검증에는 별도 가상 데이터 시트 사용 |
| `ACCOUNTS_SHEET_URL` | `Users` 탭이 있는 별도 계정 시트 주소. 초기 검증은 가상 계정 시트 사용 |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | 서버용 서비스 계정 JSON 한 줄. 로컬은 `backend/service_account.json` 사용 가능 |
| `AUTH_SECRET` | IEP 앱만의 무작위 서명 키. 32자 이상 |
| `IEP_AI_MODE` | 기본값 `off`. 로컬 개발 `mock`, 승인 후 실제 호출 `gemini` |
| `GEMINI_API_KEY` | Gemini API 키. AI Studio에서 학교 승인 프로젝트의 키를 확인한 뒤 `GEMINI_API_KEY=발급받은값` 형식으로 입력 |
| `GEMINI_MODEL` | 기본 `gemini-3.5-flash-lite`. 승인 프로젝트에서 접근과 응답 규격 확인 |
| `IEP_PILOT_GRANTS_JSON` | 승인받은 계정별 학급과 동작을 담은 서버 전용 JSON 객체 |
| `ENVIRONMENT` | 공개·시범 배포는 `production`. 로컬 가상 환경은 `development` |

`GEMINI_API_KEY`와 `IEP_AI_MODE=gemini`를 설정한 뒤 서버를 재시작하면 로그인 화면 이후 Gemini 모드가 표시된다. 이 표시는 서버 설정 상태다. 연결 검증은 승인 후 가상 학생 한 건으로 초안 요청이 성공했을 때 완료한다. [Google AI Studio API 키 안내](https://ai.google.dev/gemini-api/docs/api-key) · [모델 안내](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)

가상 계정 한 명의 권한 예시는 다음과 같다.

```dotenv
IEP_PILOT_GRANTS_JSON='{"qa":{"read":["고1-1"],"write":["고1-1"],"export":["고1-1"]}}'
```

시범 계정은 PBSTeam의 학급 범위 안에서 이 설정이 추가로 허용한 범위만 사용한다. 운영 모드에서 허용 학급이 비어 있으면 로그인 후 안내 화면을 표시하고 학생 자료 접근을 거부한다. 로컬 개발 모드에서 설정이 비면 가상 검증을 위해 기존 계정 범위를 사용한다.

## 전교 재학생 운영

운영 배포는 `IEP_ACCESS_MODE=school`을 사용한다. 담당 교사는 PBSTeam에 배정된 학급의 재학생을 선택해 작성·복사한다. 과정부장과 학교 관리자는 담당 범위를 조회하고 직접 배정된 학급에서 작성·출력한다. 전출 전 저장본은 원래 학급에서 조회한다. 학교 관리자는 학급 현황의 명단 동기화 버튼을 사용한다. 이동·제외가 있으면 변경 건수를 확인한 뒤 적용한다.

명단은 PBSTeam TierStatus의 학급·학생코드·재학여부 열에서 읽어 IEP 전용 학급학생 탭에 기록한다. `PYTHONPATH=backend python scripts/sync_roster.py`로 쓰기 전에 차이를 조회한다. 최초 등록 기준은 190명·32학급이며 이후에는 해당 시점의 재학 원장을 따른다. 학교 모드가 설정되지 않은 배포는 기존 시범 권한 규칙을 쓴다.

## 교사 작업 순서

1. 담당 학급에서 학생코드와 과목을 입력하거나 여러 명의 계획을 붙여넣는다.
2. 11-2월 관찰 근거에 활동 조건, 실제 학생 반응, 의사소통 방식, 촉구, 기록한 횟수를 한 줄에 한 건씩 적는다.
3. Gemini 사용 시 목표·평가 계획·관찰·8-10월 평가에서 식별정보를 제거했는지 확인한다. AI 초안은 목표에 관련된 관찰을 제시한다. 학기 초안은 두 기간의 근거가 필요하다.
4. 관찰을 골라 평가 칸에 반영하고 문장을 다듬는다. 저장 후 학급 목록에서 다시 열어 확인한다.
5. 각 평가 칸의 나이스용 복사 버튼을 사용한다. 필요하면 A4 미리보기에서 인쇄하거나 HWPX를 저장한다.

저장 실패 시 현재 입력과 붙여넣기 내용은 화면에 남는다. 같은 내용을 다시 저장하면 같은 요청 ID를 사용한다. 동시 수정 안내가 뜨면 현재 문장을 학교가 승인한 작업 공간에 보존하고 목록을 새로고침해 최신본과 비교한다. 새로고침·학생 변경·로그아웃 전에 미저장 입력을 확인한다. 브라우저 저장소에는 학생 초안을 두지 않는다.

## 테스트

```bash
PYTHONPATH=backend python -m unittest discover -s tests -v
npm --prefix frontend run lint
npm --prefix frontend run build
```

API 키 존재 여부는 값을 출력하지 않고 확인할 수 있다.

```bash
PYTHONPATH=backend:tests python scripts/verify_gemini.py
```

외부 비용 승인을 받은 뒤에만 위 명령에 `--approved-call`을 붙인다. 가상 학생 9001 한 건으로 최대 한 번 호출하며 시트에 접속하지 않는다.

서버 테스트는 가상 Sheets와 Gemini 응답을 사용한다. 평가 품질 기준과 가상 학생 목록은 [평가 초안 검증](docs/evaluation-quality.md), 시트·권한·감사 계획은 [시범 운영 기준](docs/pilot-operation.md)에 있다.
