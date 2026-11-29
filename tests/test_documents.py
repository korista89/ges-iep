import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import main
from test_evaluation import Book, Sheet


class DocumentsTest(unittest.TestCase):
    def setUp(self):
        self.users = Book(
            Users=Sheet(
                ["ID", "Password", "Role", "ClassID", "Active", "PwExpires", "AssignedClasses", "Roles"],
                ["qa", "qa-test-only", "teacher", "411", "true", "", "", ""],
                ["other", "qa-test-only", "teacher", "412", "true", "", "", ""],
            )
        )
        self.book = Book(
            학급학생=Sheet(
                ["학급", "학생코드"],
                ["고1-1", "9001"],
                ["고1-1", "9002"],
                ["고1-1", "9003"],
                ["고1-2", "9004"],
            )
        )
        config = patch.multiple(
            main.settings,
            SHEET_URL="https://docs.google.com/spreadsheets/d/docs-test/edit",
            ACCOUNTS_SHEET_URL="https://docs.google.com/spreadsheets/d/accounts-test/edit",
            AUTH_SECRET="x" * 48,
            ENVIRONMENT="development",
        )
        env = patch.dict(
            os.environ,
            {"IEP_AI_MODE": "mock", "IEP_ACCESS_MODE": "school", "IEP_PILOT_GRANTS_JSON": "", "GEMINI_API_KEY": ""},
        )
        connection = patch.object(main, "get_sheets_client", return_value=self)
        for active in (config, env, connection):
            active.start()
            self.addCleanup(active.stop)
        self.browser = self.enterContext(TestClient(main.app, base_url="https://testserver"))

    def open_by_key(self, key):
        self.assertEqual(key, "accounts-test")
        return self.users

    def open_by_url(self, url):
        self.assertEqual(url, main.settings.SHEET_URL)
        return self.book

    def login(self, account="qa"):
        res = self.browser.post("/api/v1/auth/login", json={"user_id": account, "password": "qa-test-only"})
        self.assertEqual(res.status_code, 200)
        return res

    def test_student_profile_save_read_scope_and_privacy(self):
        self.login()
        payload = {
            "year": "2027",
            "classroom": "고1-1",
            "code": "9001",
            "learning": "시각 절차표를 보고 생활 과제를 수행함.",
            "comm": "일상에서 2~3어절 문장으로 요구를 표현함.",
            "life": "스스로 식판 정리와 손 씻기를 함.",
            "health": "전반적인 건강 상태가 양호함.",
            "guide": "활동 전 먼저-다음을 그림으로 보여 주면 잘 따름.",
            "notes": "해당 없음",
            "guardian": "가정에서도 같은 시각 순서표 활용을 희망함.",
            "updated_date": "2026-11-29",
        }
        res = self.browser.post("/api/v1/student-profiles", json=payload)
        self.assertEqual(res.status_code, 200, res.text)
        listed = self.browser.get("/api/v1/student-profiles", params={"classroom": "고1-1", "year": "2027"})
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()), 1)
        self.assertEqual(listed.json()[0]["code"], "9001")
        self.assertEqual(listed.json()[0]["notes"], "해당 없음")

        # 개인정보 차단
        bad = {**payload, "learning": "이름: 홍길동 학생은 읽기가 가능함."}
        self.assertEqual(self.browser.post("/api/v1/student-profiles", json=bad).status_code, 422)

        # 타 학급 및 미등록 학생코드 차단
        self.assertEqual(self.browser.post("/api/v1/student-profiles", json={**payload, "classroom": "고1-2", "code": "9004"}).status_code, 403)
        self.assertEqual(self.browser.post("/api/v1/student-profiles", json={**payload, "code": "9004"}).status_code, 422)

        # 감사 로그 기록 확인
        audit_res = self.browser.post(
            "/api/v1/documents/print-audit",
            json={"doc": "profile", "classroom": "고1-1", "code": "9001", "format": "hwpx"},
        )
        self.assertEqual(audit_res.status_code, 200)
        actions = [row[1] for row in self.book.worksheet("접속기록").rows[1:]]
        self.assertIn("학생 특성 요약 HWPX 저장", actions)


    def test_iep_plan_save_read_and_evidence_draft(self):
        self.login()
        plan = {
            "year": "2027",
            "semester": "1",
            "classroom": "고1-1",
            "code": "9001",
            "domain": "의사소통",
            "current_level": "2~3어절 문장으로 일상 요구를 표현함.",
            "semester_goal": "학교 일상에서 필요한 물건이나 도움을 문장으로 요청한다.",
            "semester_eval": "",
            "notes": "해당 없음",
            "guardian_note": "가정에서도 문장 요청을 격려함.",
            "periods": {
                "3-4월": {
                    "goal": "매점에서 원하는 간식을 2어절 문장으로 5회 중 4회 요청한다.",
                    "content": "간식 이름 말하기\n필요한 물건 요청하기",
                    "method": "직접교수, 모델링",
                    "criteria": "매점에서 2어절 문장으로 5회 중 4회 요청하는가?",
                    "evaluation": "3-4월에는 모델링 후 5회 중 4회 문장으로 요청함.",
                },
                "5-7월": {
                    "goal": "교실과 매점에서 촉구 없이 5회 중 4회 요청한다.",
                    "content": "독립 문장 요청하기",
                    "method": "시간지연, 시각적 촉구",
                    "criteria": "촉구 없이 5회 중 4회 요청하는가?",
                    "evaluation": "5-7월에는 독립적으로 5회 중 4회 요청함.",
                },
            },
        }
        saved = self.browser.post("/api/v1/iep/plans", json=plan)
        self.assertEqual(saved.status_code, 200, saved.text)
        listed = self.browser.get("/api/v1/iep/plans", params={"classroom": "고1-1", "year": "2027"})
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()), 1)
        self.assertEqual(listed.json()[0]["periods"]["3-4월"]["method"], "직접교수, 모델링")

        # 시행기록이 없으면 기간 평가 초안은 비워 두고, 두 기간 평가가 모두 있으면 학기 평가 초안만 생성됨
        draft = self.browser.post("/api/v1/iep/draft", json=plan)
        self.assertEqual(draft.status_code, 200, draft.text)
        body = draft.json()
        self.assertEqual(body["choices"]["3-4월"], [])
        self.assertIn("시행기록", body["messages"]["3-4월"])
        self.assertEqual(len(body["choices"]["semester_eval"]), 2)

        # 한 기간 평가가 비어 있고 시행기록도 없으면 학기 평가 초안을 비움
        missing_p2 = {
            **plan,
            "periods": {**plan["periods"], "5-7월": {**plan["periods"]["5-7월"], "evaluation": ""}},
        }
        draft2 = self.browser.post("/api/v1/iep/draft", json=missing_p2)
        self.assertEqual(draft2.status_code, 200)
        self.assertEqual(draft2.json()["choices"]["semester_eval"], [])
        self.assertIn("필요합니다", draft2.json()["messages"]["semester_eval"])

        # 잘못된 학기-기간 조합 거부
        wrong_period = {**plan, "periods": {"8-10월": plan["periods"]["3-4월"]}}
        self.assertEqual(self.browser.post("/api/v1/iep/plans", json=wrong_period).status_code, 422)


    def test_monitoring_trials_save_and_feed_iep_draft(self):
        self.login()
        trial_payload = {
            "year": "2027",
            "semester": "1",
            "classroom": "고1-1",
            "code": "9003",
            "domain": "의사소통",
            "period": "3-4월",
            "criterion_pct": 80,
            "rows": [
                {"date": "2027-03-10", "trials": ["O", "O", "X", "O", "O"], "promptLevel": 3, "commMode": "AAC", "note": ""},
                {"date": "2027-03-17", "trials": ["O", "O", "O", "O", "O"], "promptLevel": 4, "commMode": "AAC", "note": ""},
            ],
            "adjustment_note": "해당 없음",
        }
        res = self.browser.post("/api/v1/monitoring/trials", json=trial_payload)
        self.assertEqual(res.status_code, 200, res.text)
        listed = self.browser.get("/api/v1/monitoring/trials", params={"classroom": "고1-1", "year": "2027"})
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()), 1)

        # 시행기록이 저장되면 IEP 기간 평가 AI 초안에 실제 기록 횟수·촉진·의사소통 방식이 반영됨
        iep_req = {
            "year": "2027",
            "semester": "1",
            "classroom": "고1-1",
            "code": "9003",
            "domain": "의사소통",
            "periods": {
                "3-4월": {"goal": "AAC 도움 상징을 5회 중 4회 누른다."},
                "5-7월": {"goal": "독립적으로 누른다.", "evaluation": "5-7월에는 시각적 촉구로 5회 중 4회 누름."},
            },
        }
        draft = self.browser.post("/api/v1/iep/draft", json=iep_req)
        self.assertEqual(draft.status_code, 200, draft.text)
        body = draft.json()
        self.assertEqual(len(body["choices"]["3-4월"]), 1)
        self.assertIn("10회 중 9회", body["choices"]["3-4월"][0])
        self.assertIn("AAC", body["choices"]["3-4월"][0])
        self.assertEqual(len(body["choices"]["semester_eval"]), 2)


    def test_meeting_minutes_save_read_and_privacy(self):
        self.login()
        payload = {
            "year": "2027",
            "semester": "1",
            "classroom": "고1-1",
            "code": "9002",
            "meeting_type": "학기 초 수립 협의",
            "meeting_date": "2027-03-10",
            "participants": ["담임교사", "교과·순회교사", "보호자"],
            "timeline": "2027-03-10 학생 현행수준과 5영역 목표를 공유함.",
            "agenda": "의사소통과 자립생활 영역에서 사진 선택판과 시각 절차표를 함께 쓰기로 협의함.",
            "subject_opinion": "해당 없음",
            "guardian_opinion": "가정에서도 같은 그림 카드를 사용하기로 희망함.",
            "decision": "담임과 교과교사가 동일한 제스처·시각 촉구를 적용하고 4월 말 점검함.",
            "head_review": "해당 없음",
        }
        res = self.browser.post("/api/v1/meetings", json=payload)
        self.assertEqual(res.status_code, 200, res.text)
        listed = self.browser.get("/api/v1/meetings", params={"classroom": "고1-1", "year": "2027"})
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()), 1)
        self.assertEqual(listed.json()[0]["participants"], ["담임교사", "교과·순회교사", "보호자"])

        # 실명 포함 거부
        bad = {**payload, "agenda": "김철수 교사 의견으로 계획을 확정함."}
        self.assertEqual(self.browser.post("/api/v1/meetings", json=bad).status_code, 422)


    def test_overview_and_sibling_session_fields(self):
        me = self.login().json()
        self.assertEqual(me["id"], "qa")
        self.assertEqual(me["role"], "teacher")
        self.assertEqual(me["classes"], ["고1-1"])
        self.assertEqual(me["scope"], "고1-1")

        # 학생 특성 1건 저장 후 overview 집계 확인
        self.browser.post(
            "/api/v1/student-profiles",
            json={"year": "2027", "classroom": "고1-1", "code": "9001", "learning": "시각 절차표로 수행함."},
        )
        ov = self.browser.get("/api/v1/overview", params={"year": "2027"})
        self.assertEqual(ov.status_code, 200, ov.text)
        data = ov.json()
        self.assertEqual(data["class_count"], 1)
        self.assertEqual(data["student_count"], 3)
        self.assertEqual(data["profile_count"], 1)
        self.assertEqual(data["by_class"][0]["classroom"], "고1-1")
