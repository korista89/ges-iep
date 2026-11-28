import re

LINE_MAX = 70
def shorten_line(line: str, limit: int = LINE_MAX) -> str:
    """긴 줄은 첫 문장만 남긴다. 첫 문장도 너무 길면 쉼표·띄어쓰기 앞에서 끊는다."""
    if len(line) <= limit:
        return line
    m = re.search(r"^(.{15,}?(?:함|음|임|됨|다|요|함\))\.)(?:\s|$)", line)
    first = m.group(1) if m else line
    if len(first) <= limit + 30:
        return first
    cut = first[:limit + 20]
    pos = max(cut.rfind(","), cut.rfind(" "))
    return (cut[:pos] if pos > limit // 2 else cut).rstrip(" ,") + "…"


def cap_sections(text: str, titles: list, per_section: int) -> str:
    """절 제목 줄은 두고, 절마다 내용 줄을 per_section개까지·한 줄 LINE_MAX자 안팎으로 자른다.
    제목 뒤에 덧붙인 말('2) 원인 분석 (전략 vs 실행)')이나 같은 줄 내용('1. 신청 사유: …')도 제목으로 알아본다.
    제목을 하나도 못 찾으면 비우지 않고 줄 수만 자른다."""
    if not text or text.lstrip().startswith("⚠"):
        return text
    out, count, inside, found = [], 0, False, False
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        head = re.match(r"^(\d{1,2}\s*[.)])?\s*(.+)$", line)
        # 번호가 있으면 제목 뒤 내용이 길어도 제목 줄, 번호가 없으면 제목으로 시작하는 짧은 줄만 제목 줄
        title = next((t for t in titles if 0 <= head.group(2).find(t) <= 3 and (head.group(1) or len(head.group(2)) <= len(t) + 25)), None)
        if title:
            found, inside, count = True, True, 0
            rest = head.group(2)[head.group(2).find(title) + len(title):]
            rest = re.sub(r"^\s*\([^)]*\)", "", rest).strip()
            number = head.group(1) or f"{titles.index(title) + 1}{')' if ')' in (head.group(1) or '') else '.'}"
            out.append(f"{number} {title}")
            body = re.split(r"[:：]", rest, maxsplit=1)[1].strip() if re.search(r"[:：]", rest) else (rest if len(rest) > 25 else "")
            if body:
                out.append(shorten_line("- " + body.lstrip("-· ")))
                count = 1
            continue
        if not inside or count >= per_section:
            continue
        out.append(shorten_line(line if line.startswith("- ") else "- " + line.lstrip("-· ")))
        count += 1
    return "\n".join(out) if found else cap_lines(text, per_section * len(titles) + len(titles))


def cap_lines(text: str, max_lines: int, keep_last: str = "") -> str:
    """줄 수 상한(협의록처럼 절 구조가 깊은 문서). keep_last로 시작하는 마지막 부분은 남긴다."""
    if not text or text.lstrip().startswith("⚠"):
        return text
    lines = [shorten_line(l.strip()) for l in text.splitlines() if l.strip()]
    if len(lines) <= max_lines:
        return "\n".join(lines)
    tail_at = next((i for i, l in enumerate(lines) if keep_last and l.startswith(keep_last)), None)
    tail = lines[tail_at:tail_at + 2] if tail_at is not None else []
    head = lines[:tail_at] if tail_at is not None else lines
    return "\n".join(head[:max_lines - len(tail)] + tail)


def tidy_document(text: str, first_title: str = "") -> str:
    """AI 문서 공통 다듬기(2026-11-28): 첫 절 앞의 제목·작성일 같은 군더더기, 마크다운(**·###·*), 통계 표기(%·n=)를 지운다.
    문서 칸에 그대로 넣어도 예시 문장과 같은 모양('- ' 줄, '~함')이 되게 한다. 오류 응답은 그대로 둔다."""
    if not text or text.lstrip().startswith("⚠"):
        return text
    lines = text.replace("**", "").splitlines()
    if first_title:  # 첫 절 제목 앞(문서 제목·보고일 등)은 버린다
        idx = next((i for i, l in enumerate(lines) if first_title in l), None)
        if idx:
            lines = lines[idx:]
    out = []
    for l in lines:
        l = re.sub(r"^\s*#{1,6}\s*", "", l)
        l = re.sub(r"^\s*[*•·]\s+", "- ", l)
        l = re.sub(r"^\s{2,}-\s+", "- ", l)
        if re.fullmatch(r"\s*-{3,}\s*", l):
            continue
        out.append(l.rstrip())
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()
    return plain_numbers(text)


def plain_numbers(text: str) -> str:
    """새 담임이 읽기 어려운 통계 표기를 지운다: '(42.1%, n=24/57)' 삭제, 남은 '56.9%'는 '10번 중 6번꼴'로."""
    text = re.sub(r"\d+(?:\.\d+)?\s*%\s*\(\s*n\s*=\s*(\d+)\s*/\s*(\d+)\s*\)", lambda m: f"{m.group(2)}번 중 {m.group(1)}번", text)
    # n=24/57 이 들어 있으면 '(57번 중 24번)'으로, 나머지 %·n= 괄호는 지운다
    text = re.sub(r"\(([^()\n]*?)\bn\s*=\s*(\d+)\s*/\s*(\d+)[^()\n]*\)", lambda m: f"({m.group(3)}번 중 {m.group(2)}번)", text)
    text = re.sub(r"\s*\([^()\n]*?(?:%|\bn\s*=)[^()\n]*\)", "", text)
    text = re.sub(r"\s*\(?\bn\s*=\s*\d+(?:\s*/\s*\d+)?\)?", "", text)
    text = re.sub(r"(\d+(?:\.\d+)?)\s*%", lambda m: f"10번 중 {max(1, round(float(m.group(1)) / 10))}번꼴", text)
    return re.sub(r"번로(?=[\s,.])", "번으로", text)  # 괄호 뒤 조사는 앞말에 붙은 것이라 그대로 둔다
