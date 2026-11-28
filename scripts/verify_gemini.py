"""승인 시 가상 학생 한 명으로 Gemini의 응답 규격을 확인한다."""
import argparse
import os

from fastapi import HTTPException

from app.main import Evaluation
from app.services.evaluation_draft import ai_mode, draft_choices
from evaluation_cases import CASES


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--approved-call", action="store_true", help="유료 호출 승인 후 가상 자료 한 건을 전송")
    args = parser.parse_args()
    mode = ai_mode()
    print("Gemini 키 설정:", "있음" if os.getenv("GEMINI_API_KEY", "").strip() else "없음")
    print("AI 모드:", mode)
    if not args.approved_call:
        print("설정만 확인했습니다. 외부 호출은 실행하지 않았습니다.")
        return 0
    if mode != "gemini":
        print("GEMINI_API_KEY와 IEP_AI_MODE=gemini를 설정하세요.")
        return 1

    code, subject, current, goal, observation, previous = CASES[0]
    item = Evaluation(
        classroom="고1-1", code=code, subject=subject, current=current, semester_goal=goal,
        goal=goal, observation=observation, previous=previous,
    )
    try:
        result = draft_choices(item, reviewed=True)
    except HTTPException as exc:
        print(f"Gemini 진단 실패 ({exc.status_code})", exc.detail)
        return 1
    if result["choices"]["period_eval"] != [observation]:
        print("연결 확인. 기간 목표에 해당하는 관찰 번호 선택은 검토가 필요합니다.")
        return 1
    print("연결 및 기간 관찰 추출 통과. 전체 사례의 의미 적합성은 교사 검토가 필요합니다.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
