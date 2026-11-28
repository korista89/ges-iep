import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import main


class EvaluationTest(unittest.TestCase):
    def setUp(self):
        self.config = patch.multiple(
            main.settings,
            SHEET_URL="https://docs.google.com/spreadsheets/d/evaluation-test/edit",
            ACCOUNTS_SHEET_URL="https://docs.google.com/spreadsheets/d/accounts-test/edit",
            AUTH_SECRET="x" * 48,
        )
        self.config.start()
        self.addCleanup(self.config.stop)

    def test_sheet_safety(self):
        with patch.object(main.settings, "SHEET_URL", ""):
            with self.assertRaises(ValueError):
                main.settings.validate()
        with patch.object(main.settings, "SHEET_URL", main.settings.ACCOUNTS_SHEET_URL + "?gid=2"):
            with self.assertRaises(ValueError):
                main.settings.validate()

    @patch.object(main, "audit")
    @patch.object(main, "account")
    @patch.object(main, "worksheet")
    @patch.object(main, "open_main_sheet")
    @patch.object(main, "client")
    @patch.object(main, "_call_llm")
    def test_three_students(self, llm, connection, book, worksheet, account, audit):
        account.return_value = {"ID": "test", "Password": "test password", "Role": "teacher", "ClassID": "411"}
        students = [
            ("9001", "교내 매점에서 문장으로 물품을 요청한다."),
            ("9002", "간식 시간에 두 사진 중 원하는 항목을 가리킨다."),
            ("9003", "개별 과제에서 도움 상징을 눌러 지원을 요청한다."),
        ]
        rows = []
        for code, goal in students:
            rows.append({"code": code, "classroom": "고1-1", "subject": "의사소통",
                         "semester_goal": goal, "goal": goal, "criteria": "5회 중 4회"})
        worksheet.return_value.append_rows.side_effect = lambda rows, **_: setattr(
            book.return_value.worksheet.return_value.get_all_values, "return_value", [main.HEADERS, *rows]
        )
        with TestClient(main.app) as browser:
            self.assertEqual(browser.get("/api/v1/auth/me").status_code, 401)
            self.assertEqual(browser.post("/api/v1/auth/login", json={"user_id": "test", "password": "test password"}).status_code, 200)
            self.assertEqual(browser.get("/api/v1/evaluations", params={"classroom": "고1-2"}).status_code, 403)
            for row in rows:
                groups = [[f"{row['goal']} ○○회 수행함. 확인 항목 {g + 1}-{i + 1}을 기록함." for i in range(3)] for g in range(4)]
                llm.return_value = {key: groups for key in ("period_eval", "semester_eval")}
                response = browser.post("/api/v1/evaluations/draft", json=row)
                self.assertEqual(response.status_code, 200)
                self.assertNotIn(row["code"], llm.call_args.args[0])
                for values in response.json().values():
                    self.assertEqual(sum(map(len, values)), 12)
                row["period_eval"] = response.json()["period_eval"][0][0]
            result = browser.post("/api/v1/evaluations", json=rows)
            self.assertEqual(result.json(), {"saved": 3})
            response = browser.get("/api/v1/evaluations", params={"classroom": "고1-1"})
            self.assertEqual([item["code"] for item in response.json()], [item["code"] for item in rows])
            rejected = browser.post("/api/v1/evaluations", json=[{**rows[0], "goal": "이름: 예시"}])
            self.assertEqual(rejected.status_code, 422)
            self.assertNotIn("이름: 예시", rejected.text)
