import json
import os
import unittest
from unittest.mock import patch
from uuid import uuid4

import gspread
import httpx
from fastapi.testclient import TestClient

from app import main
from app.services import evaluation_draft
from evaluation_cases import CASES


class Sheet:
    def __init__(self, *rows):
        self.rows = list(rows)
        self.col_count = len(rows[0]) if rows else 0
        self.fail_after_append = False
        self.concurrent_append = False

    def get_all_values(self):
        return [row[:] for row in self.rows]

    def row_values(self, index):
        return self.rows[index - 1] if index <= len(self.rows) else []

    def batch_get(self, ranges):
        result = []
        for column in ranges:
            index = ord(column[0]) - ord("A")
            if self.rows[0][index] == "Password":
                raise AssertionError("계정 선택 목록에서 비밀번호 열을 요청함")
            result.append([[row[index]] if len(row) > index else [] for row in self.rows[1:]])
        return result

    def add_cols(self, count):
        self.col_count += count

    def update(self, *, values, **kwargs):
        self.rows[:1] = values

    def append_rows(self, rows, **kwargs):
        if self.concurrent_append:
            first = rows[0][:]
            first[main.HEADERS.index("저장ID")] = str(uuid4())
            first[main.HEADERS.index("묶음행수")] = "1"
            first[main.HEADERS.index("11-2월 평가")] = "먼저 저장한 문장"
            self.rows.append(first)
        self.rows.extend(rows)
        if self.fail_after_append:
            raise main.RequestException("가상 통신 오류")

    def append_row(self, row, **kwargs):
        self.append_rows([row], **kwargs)


class Book:
    def __init__(self, **tabs):
        self.tabs = tabs

    def worksheet(self, title):
        if title not in self.tabs:
            raise gspread.WorksheetNotFound(title)
        return self.tabs[title]

    def add_worksheet(self, title, **kwargs):
        sheet = self.tabs[title] = Sheet()
        sheet.col_count = kwargs.get("cols", 0)
        return sheet


class EvaluationTest(unittest.TestCase):
    def setUp(self):
        self.users = Book(Users=Sheet(
            ["ID", "Password", "Role", "ClassID", "Active", "PwExpires", "AssignedClasses", "Roles"],
            ["qa", "qa-test-only", "teacher", "411", "true", "", "", ""],
            ["other", "qa-test-only", "teacher", "412", "true", "", "", ""],
            ["admin-qa", "qa-test-only", "admin", "", "true", "", "", ""],
        ))
        self.book = Book()
        config = patch.multiple(
            main.settings,
            SHEET_URL="https://docs.google.com/spreadsheets/d/evaluation-test/edit",
            ACCOUNTS_SHEET_URL="https://docs.google.com/spreadsheets/d/accounts-test/edit",
            AUTH_SECRET="x" * 48, ENVIRONMENT="development",
        )
        env = patch.dict(os.environ, {"IEP_AI_MODE": "mock", "IEP_ACCESS_MODE": "pilot", "IEP_PILOT_GRANTS_JSON": "", "GEMINI_API_KEY": ""})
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
        return self.browser.post("/api/v1/auth/login", json={"user_id": account, "password": "qa-test-only"})

    def row(self, index=0, **kwargs):
        code, subject, current, goal, observation, previous = CASES[index]
        return dict({"classroom": "고1-1", "code": code, "subject": subject, "current": current,
                     "goal": goal, "semester_goal": goal, "observation": observation, "previous": previous}, **kwargs)

    def save(self, *rows, request_id=None):
        return self.browser.post("/api/v1/evaluations", json=rows, headers={"Request-Id": request_id or str(uuid4())})

    def records(self):
        response = self.browser.get("/api/v1/evaluations", params={"classroom": "고1-1"})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def draft(self, row, reviewed=False):
        return self.browser.post("/api/v1/evaluations/draft", params={"reviewed": reviewed}, json=row)

    def test_sheet_safety(self):
        for invalid in ("", main.settings.ACCOUNTS_SHEET_URL + "?gid=2"):
            with self.subTest(invalid=invalid), patch.object(main.settings, "SHEET_URL", invalid):
                with self.assertRaises(ValueError):
                    main.settings.validate()

    def test_mock_drafts_and_no_evidence(self):
        self.assertEqual(self.login().json()["ai_mode"], "mock")
        for index, (code, _, _, _, observation, previous) in enumerate(CASES):
            with self.subTest(code=code):
                result = self.draft(self.row(index))
                self.assertEqual(result.status_code, 200, result.text)
                data = result.json()
                self.assertEqual(data["mode"], "mock")
                self.assertEqual(data["choices"]["period_eval"], [observation])
                if previous:
                    self.assertEqual(data["choices"]["semester_eval"], ["11-2월: " + observation, "8-10월: " + previous])
                else:
                    self.assertEqual(data["choices"]["semester_eval"], [])
                    self.assertIn("근거", data["messages"]["semester_eval"])
        with patch.object(evaluation_draft, "_call_llm") as llm:
            result = self.draft(self.row(observation="\n "))
            self.assertEqual(result.status_code, 422)
            llm.assert_not_called()

    def test_gemini_payload_and_rejection(self):
        self.login()
        with patch.dict(os.environ, {"IEP_AI_MODE": "gemini", "GEMINI_API_KEY": "test-only"}), \
                patch.object(evaluation_draft, "_call_llm") as llm:
            self.assertEqual(self.draft(self.row()).status_code, 422)
            rejected = self.draft(self.row(observation="성명: 가상정보"), reviewed=True)
            self.assertEqual(rejected.status_code, 422)
            self.assertNotIn("가상정보", rejected.text)
            llm.assert_not_called()
            llm.return_value = {"period_eval": [1], "semester_eval": [2, 1]}
            result = self.draft(self.row(observation="9001 코드. " + CASES[0][4], period_eval="저장된 문장"), reviewed=True)
            self.assertEqual(result.status_code, 200, result.text)
            prompt = llm.call_args.args[0]
            self.assertNotIn("9001", prompt)
            self.assertNotIn("고1-1", prompt)
            self.assertNotIn("저장된 문장", prompt)
            self.assertNotIn(CASES[0][2], prompt)
            self.assertIn("[번호 삭제]", prompt)
            for bad in ({"period_eval": [2], "semester_eval": []},
                        {"period_eval": ["1"], "semester_eval": []},
                        {"period_eval": [1], "semester_eval": [1]},
                        {"period_eval": [1, 1], "semester_eval": []}):
                llm.return_value = bad
                self.assertEqual(self.draft(self.row(), reviewed=True).status_code, 502)
            llm.return_value = {"period_eval": [], "semester_eval": []}
            result = self.draft(self.row(), reviewed=True)
            self.assertEqual(result.json()["choices"]["period_eval"], [])

    def test_gemini_transport_errors(self):
        self.login()
        request = httpx.Request("POST", "https://example.test")
        with patch.dict(os.environ, {"IEP_AI_MODE": "gemini", "GEMINI_API_KEY": "test-only"}), \
                patch.object(evaluation_draft.httpx, "post") as post:
            for error, status in (
                (httpx.ConnectTimeout("private", request=request), 504),
                (httpx.ConnectError("private", request=request), 503),
                (None, 429), (None, 403), (None, 503), (None, 502),
            ):
                with self.subTest(status=status, error=type(error)):
                    post.side_effect = error
                    provider_status = 200 if status == 502 else status
                    post.return_value = httpx.Response(provider_status, text="private", request=request)
                    response = self.draft(self.row(), reviewed=True)
                    expected = 503 if status == 403 else status
                    self.assertEqual(response.status_code, expected, response.text)
                    self.assertNotIn("private", response.text)
            post.return_value = httpx.Response(200, request=request, json={"candidates": [{
                "finishReason": "STOP", "content": {"parts": [{"text": '{"period_eval":[1],"semester_eval":[1,2]}'}]},
            }]})
            self.assertEqual(self.draft(self.row(), reviewed=True).status_code, 200)

    def test_public_login_choices(self):
        self.users.worksheet("Users").rows[2][4] = "false"
        response = self.browser.get("/api/v1/auth/accounts")
        self.assertEqual(response.json(), [{"id": "qa", "tab": "teacher"}, {"id": "admin-qa", "tab": "admin"}])
        self.assertEqual(self.browser.get("/api/v1/evaluations", params={"classroom": "고1-1"}).status_code, 401)

    def test_role_scope_api(self):
        self.assertEqual(self.browser.get("/api/v1/auth/me").status_code, 401)
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.browser.get("/api/v1/evaluations", params={"classroom": "고1-2"}).status_code, 403)
        forbidden = self.row(classroom="고1-2")
        self.assertEqual(self.save(forbidden).status_code, 403)
        self.assertEqual(self.draft(forbidden).status_code, 403)
        self.assertEqual(self.browser.post("/api/v1/evaluations/print-audit", json=forbidden).status_code, 403)
        self.assertNotIn("2026평가", self.book.tabs)
        with patch.object(main.settings, "ENVIRONMENT", "production"):
            self.assertEqual(self.login("admin-qa").json()["classes"], [])
            self.assertEqual(self.save(self.row()).status_code, 403)
        grant = {"qa": {"read": ["고1-1", "고1-2"], "write": [], "export": []}}
        with patch.dict(os.environ, {"IEP_PILOT_GRANTS_JSON": json.dumps(grant)}):
            self.assertEqual(self.login().json()["access"]["read"], ["고1-1"])
            self.assertEqual(self.records(), [])
            self.assertEqual(self.save(self.row()).status_code, 403)
            self.assertEqual(self.draft(self.row()).status_code, 403)
            self.assertEqual(self.browser.post("/api/v1/evaluations/print-audit", json=self.row()).status_code, 403)
        self.users.worksheet("Users").rows[1][4] = " false "
        self.assertEqual(self.browser.get("/api/v1/auth/me").status_code, 401)
        self.assertEqual(len(self.users.worksheet("Users").rows), 4)

    @patch.dict(os.environ, {"IEP_ACCESS_MODE": "school"})
    def test_school_roster_and_evaluation_scope(self):
        self.book.tabs["학급학생"] = Sheet(["학급", "학생코드"], ["고1-1", "9001"], ["고1-2", "9002"])
        url = "/api/v1/class-workspace"
        home, other = {"classroom": "고1-1"}, {"classroom": "고1-2"}
        self.assertEqual(self.browser.get(url, params=home).status_code, 401)
        self.assertEqual(self.login().json()["access"]["write"], ["고1-1"])
        self.assertEqual(self.browser.get(url, params=home).json(), {"students": ["9001"], "evaluations": []})
        self.assertEqual(self.browser.get(url, params=other).status_code, 403)
        self.assertEqual(self.browser.post("/api/v1/classes/students/sync-pbst").status_code, 403)
        self.assertEqual(self.save(self.row(code="9001"), self.row(code="9002")).status_code, 422)
        self.assertEqual(self.records(), [])
        self.assertEqual(self.save(self.row(code="9001")).status_code, 200)
        self.assertEqual(self.draft(self.row(code="9002")).status_code, 422)
        self.book.tabs["학급학생"].rows[1][0] = "고1-2"
        self.assertEqual(len(self.browser.get(url, params=home).json()["evaluations"]), 1)
        self.assertEqual(self.save(self.row(code="9001")).status_code, 422)
        self.assertEqual(self.browser.post("/api/v1/evaluations/print-audit?format=copy", json=self.row(code="9001")).status_code, 422)
        del self.book.tabs["학급학생"].rows[1]
        admin = self.login("admin-qa").json()
        self.assertTrue(admin["can_sync_roster"])
        self.assertIn("고1-2", admin["access"]["export"])
        self.assertNotIn("예비", admin["access"]["read"])
        self.assertEqual(self.browser.get(url, params=other).json()["students"], ["9002"])
        self.assertEqual(self.save(self.row(classroom="고1-2", code="9002")).status_code, 200)

    @patch.dict(os.environ, {"IEP_ACCESS_MODE": "school"})
    def test_school_scope_matches_sibling_pbst_and_ges_cu(self):
        prof = main.profile({"ID": "fixture", "Role": "pbst_staff"})
        self.assertIn("고1-1", main.permissions(prof)["read"])
        self.assertNotIn("예비", main.permissions(prof)["read"])
        head = main.profile({"ID": "고등학교부장", "Role": "division_head", "ClassID": "고등학교"})
        self.assertEqual(main.permissions(head)["write"], ["고1-1", "고1-2", "고2-1", "고2-2", "고3-1", "고3-2", "고순회"])
        prof = main.profile({"ID": "fixture", "Role": "teacher", "AssignedClasses": "340,440"})
        self.assertEqual(main.permissions(prof)["write"], ["중순회", "고순회"])

    def test_shared_failures_survive_process_counter_reset(self):
        with patch.object(main.settings, "ENVIRONMENT", "production"):
            for _ in range(main.login_throttle.MAX_FAILS):
                main.login_throttle.record_success("qa")
                failure = self.browser.post("/api/v1/auth/login", json={"user_id": "qa", "password": "wrong"})
                self.assertEqual(failure.status_code, 401)
            main.login_throttle.record_success("qa")
            self.assertEqual(self.login().status_code, 429)
            self.assertEqual(self.login("other").status_code, 200)

    def test_save_retry_and_stale_revision(self):
        self.login()
        rows = [self.row(i) for i in range(3)]
        request_id = str(uuid4())
        response = self.save(*rows, request_id=request_id)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.save(*rows, request_id=request_id).json(), response.json())
        self.assertEqual(self.save(self.row(goal="다른 목표"), *rows[1:], request_id=request_id).status_code, 409)
        self.assertEqual(len(self.book.worksheet("2026평가").rows), 4)
        self.assertEqual([row["code"] for row in self.records()], [row["code"] for row in rows])
        first = self.records()[0]
        self.assertEqual(self.save({**first, "period_eval": "새 문장"}).status_code, 200)
        self.assertEqual(self.save({**first, "period_eval": "지난 창의 문장"}).status_code, 409)
        self.assertEqual(self.records()[0]["period_eval"], "새 문장")
        sheet = self.book.worksheet("2026평가")
        sheet.fail_after_append = True
        retry_id = str(uuid4())
        third = self.row(3)
        self.assertEqual(self.save(third, request_id=retry_id).status_code, 503)
        self.assertEqual(self.save(third, request_id=retry_id).status_code, 200)
        self.assertEqual(len([r for r in self.records() if r["code"] == third["code"]]), 1)
        self.assertEqual(self.save(self.row(4), self.row(4)).status_code, 400)

    def test_interleaved_save_rejects_whole_batch(self):
        self.login()
        self.save(self.row())
        sheet = self.book.worksheet("2026평가")
        sheet.concurrent_append = True
        current = self.records()[0]
        losing = self.save({**current, "period_eval": "늦게 저장한 문장"}, self.row(1))
        self.assertEqual(losing.status_code, 409, losing.text)
        self.assertEqual(len(self.records()), 1)
        self.assertEqual(self.records()[0]["period_eval"], "먼저 저장한 문장")

    def test_legacy_worksheet_preserves_data(self):
        self.login()
        legacy = self.row(period_eval="기존 평가")
        values = ["2026", "2", *(legacy.get(field, "") for field in main.FIELDS if field != "observation")]
        ws = self.book.tabs["2026평가"] = Sheet(main.LEGACY_HEADERS, values)
        self.assertEqual(self.records()[0]["period_eval"], "기존 평가")
        self.assertEqual(self.records()[0]["revision"], "legacy-2")
        self.assertEqual(self.save(self.row(1)).status_code, 200)
        self.assertEqual(ws.rows[0], main.HEADERS)
        self.assertEqual(self.records()[0]["period_eval"], "기존 평가")


    def test_eval2026_observation_examples_and_ai_draft(self):
        self.login("qa")
        payload = {
            "classroom": "고1-1",
            "code": "9001",
            "subject": "국어",
            "competency": "의사소통",
            "current": "친숙한 낱말을 읽고 그림과 짝지을 수 있음.",
            "semester_goal": "시각 단서를 활용해 일상 낱말을 5회 중 4회 읽는다.",
            "goal": "그림카드를 보고 2어절로 요구를 5회 중 4회 표현한다.",
            "previous": "8-10월 수업에서 그림카드를 보고 5회 중 3회 반응함.",
            "content": "그림카드 변별하기\n2어절 말하기",
            "method": "시각적 촉구(자료), 모델링",
            "criteria": "그림카드를 보고 2어절로 5회 중 4회 표현하는가?",
            "checklist": ["낱말·짧은 구어(2~3어절) 사용", "간접 언어·시각 촉구로 수행"],
        }
        res = self.browser.post("/api/v1/evaluations/observation-examples", json=payload)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        c_8_10 = sum(len(g["items"]) for g in body["period_8_10"])
        c_11_2 = sum(len(g["items"]) for g in body["period_11_2"])
        self.assertEqual(c_8_10, 30)
        self.assertEqual(c_11_2, 30)

        draft_res = self.browser.post(
            "/api/v1/evaluations/ai-draft",
            json={
                "classroom": "고1-1",
                "code": "9001",
                "subject": "국어",
                "competency": "의사소통",
                "current": payload["current"],
                "semester_goal": payload["semester_goal"],
                "goal": payload["goal"],
                "criteria": payload["criteria"],
                "previous": payload["previous"],
                "obs_8_10": body["period_8_10"][0]["items"][0],
                "obs_11_2": body["period_11_2"][0]["items"][0],
            },
        )
        self.assertEqual(draft_res.status_code, 200)
        draft = draft_res.json()
        self.assertTrue(draft["period_eval"].endswith(("함.", "음.", "됨.")))
        self.assertTrue(draft["semester_eval"].endswith(("함.", "음.", "됨.")))
        self.assertNotIn("%", draft["period_eval"])
        self.assertNotIn("%", draft["semester_eval"])
