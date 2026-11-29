from app.services.eval_helper_2026 import (
    CHECKLIST_DOMAINS,
    COMPETENCIES_2026,
    SUBJECTS_2026,
    check_neis_eval_text,
    extract_student_clues,
    generate_iep_eval_draft,
    suggest_observation_examples,
    validate_observed_date,
)


def test_config_constants():
    assert len(CHECKLIST_DOMAINS) == 12
    assert len(COMPETENCIES_2026) == 6
    assert "과학" in SUBJECTS_2026
    assert "지식정보처리역량" in COMPETENCIES_2026


def test_extract_student_clues_detects_keywords_and_filters_sensitive():
    res = extract_student_clues(
        learning_text="그림카드를 가리키며 2단계 지시를 차례로 수행함.\n연락처 010-1234-5678",
        iep_text="지층의 색깔과 두께를 비교하고 세 문장으로 설명함.",
        plan_semester2="2학기 목표: 시각적 촉구 아래 과학 개념을 변별한다.",
        plan_period_11_2="11-2월 목표: 그림카드로 속성을 5회 중 4회 분류한다.",
    )
    assert len(res["clues"]) == 3
    assert any(not c["ai_sendable"] for c in res["clues"])
    assert "comm" in res["recommended_checklist"]
    assert "numeracy" in res["recommended_checklist"]


def test_generate_iep_eval_draft_fallback_without_gemini(monkeypatch):
    monkeypatch.setenv("IEP_AI_MODE", "off")
    res = generate_iep_eval_draft(
        subject="과학",
        competency="지식정보처리역량",
        eval_type="11-2월",
        observations=[
            {"period": "11-2월", "observed_date": "2026-11-15", "observation": "지층 모형을 관찰하고 색깔을 구별해 말함.", "prompt_level": "시각적 촉구"},
        ],
        plan_semester2="2학기 과학 목표",
        plan_period_11_2="11-2월 과학 목표",
    )
    assert res["used_count"] == 1
    assert "지층 모형을 관찰하고" in res["draft"]


def test_suggest_observation_examples_fallback(monkeypatch):
    monkeypatch.setenv("IEP_AI_MODE", "off")
    examples = suggest_observation_examples(
        subject="과학",
        competency="지식정보처리역량",
        period="11-2월",
    )
    assert len(examples) >= 3
    assert all("과학" in e for e in examples)


def test_check_neis_eval_text():
    res = check_neis_eval_text("지층 모형을 관찰하고 색깔을 정확히 구별하여 말함.")
    assert res["passed"] is True
    assert res["char_count"] > 10
    assert res["utf8_bytes"] > res["char_count"]


def test_validate_observed_date():
    ok, _ = validate_observed_date("2026-11-15")
    assert ok is True
    ok_bad, msg = validate_observed_date("2099-01-01")
    assert ok_bad is False
    assert "미래 날짜" in msg
