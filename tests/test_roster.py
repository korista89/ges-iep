import unittest
from unittest.mock import Mock

from fastapi import HTTPException

from app.services.roster import HEADERS, source_roster, store_roster


class RosterTest(unittest.TestCase):
    def setUp(self):
        self.book = Mock()
        self.sheet = self.book.worksheet.return_value
        self.sheet.row_values.return_value = ["학급", "이름", "학생코드", "메모", "재학여부"]
        self.sheet.batch_get.return_value = [
            [["유치원 1학년 1반"], ["고등 순회학급"], ["전공과 1학년 1반"]],
            [["1019"], ["4409"], ["5119"]], [["O"], ["O"], ["X"]],
        ]

    def test_only_enrolled_and_selected_columns(self):
        self.assertEqual(source_roster(self.book), {"1019": "유1", "4409": "고순회"})
        self.sheet.batch_get.assert_called_once_with(["A2:A", "C2:C", "E2:E"])
        self.sheet.get_all_values.assert_not_called()

    def test_reject_conflict_and_empty_source(self):
        self.sheet.batch_get.return_value[0][0] = ["중순회"]
        with self.assertRaises(HTTPException):
            source_roster(self.book)
        self.sheet.batch_get.return_value = [[], [], []]
        with self.assertRaises(HTTPException):
            source_roster(self.book)

    def test_replace_active_snapshot_without_duplicate_or_other_tab_writes(self):
        self.sheet.id, self.sheet.row_count = 55, 100
        roster = {"1019": "유1"}
        self.sheet.get_all_values.return_value = [HEADERS, ["고순회", "4409"]]
        store_roster(self.book, roster)
        req = self.book.batch_update.call_args.args[0]["requests"][0]["updateCells"]
        self.assertEqual(req["range"], {"sheetId": 55, "startColumnIndex": 0, "endColumnIndex": 2})
        self.assertEqual([[cell["userEnteredValue"]["stringValue"] for cell in row["values"]] for row in req["rows"]],
                         [HEADERS, ["유1", "1019"]])
        self.sheet.get_all_values.return_value = [HEADERS, ["유1", "1019"]]
        store_roster(self.book, roster)
        self.book.batch_update.assert_called_once()
