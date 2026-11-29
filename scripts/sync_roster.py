"""PYTHONPATH=backend python scripts/sync_roster.py [--apply]"""
import argparse

from app import main
from fastapi import HTTPException
from app.services.roster import source_roster, sync_roster


def run():
    parser = argparse.ArgumentParser(description="PBST 재학생 코드를 IEP 전용 명단과 대조합니다.")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--expect-students", type=int)
    parser.add_argument("--expect-classes", type=int)
    parser.add_argument("--confirmation", default="")
    args = parser.parse_args()
    main.settings.validate()
    source = main.client(readonly=True).open_by_key(main.sheet_id(main.settings.ACCOUNTS_SHEET_URL))
    roster = source_roster(source)
    count, classes = len(roster), len(set(roster.values()))
    print(f"PBST 재학생 {count}명, {classes}학급")
    if args.expect_students not in (None, count) or args.expect_classes not in (None, classes):
        raise SystemExit("예상 인원 또는 학급 수가 달라 등록을 중단했습니다.")
    book = main.open_main_sheet(main.client(readonly=not args.apply))
    report = sync_roster(book, roster, apply=args.apply, confirmation=args.confirmation)
    print("추가", report["added"], "이동", report["moved"], "제외", report["removed"])
    print("IEP 학급학생 탭 전체 대조 일치" if args.apply else "읽기 전용 대조")
    if not args.apply and (report["moved"] or report["removed"]):
        print("변경 확인값", report["confirmation"])


if __name__ == "__main__":
    try:
        run()
    except HTTPException as exc:
        raise SystemExit(f"명단 검증 중단 ({exc.status_code}) {exc.detail}") from None
    except Exception as exc:
        raise SystemExit(f"재학생 명단 처리 실패 ({type(exc).__name__}).") from None
