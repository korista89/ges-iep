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
