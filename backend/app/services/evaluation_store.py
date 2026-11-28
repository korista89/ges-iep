import hashlib
import json

from fastapi import HTTPException

from app.core.time import now_kst


def record_key(record):
    return (record["classroom"], record["code"], record["subject"])


def read_history(rows, headers, legacy_headers, fields):
    if rows and rows[0] not in (headers, legacy_headers):
        raise HTTPException(503, "2026평가 시트 머리글을 확인하세요.")
    records = {}
    attempts = {}
    version_index = headers.index("저장ID")

    cursor = 1
    while cursor < len(rows):
        row = rows[cursor]
        line_number = cursor + 1
        version = row[version_index] if len(row) > version_index else ""
        if not version:
            cursor += 1
            if row[:2] == ["2026", "2"] and len(row) >= 5 and not any(row[version_index:]):
                record = {key: row[i] if i < len(row) else "" for i, key in enumerate(fields, start=2)}
                records[record_key(record)] = {**record, "revision": f"legacy-{line_number}"}
            continue
        try:
            count = int(row[version_index + 2])
        except (ValueError, IndexError):
            count = 0
        if not 1 <= count <= 100:
            raise HTTPException(503, "2026평가 저장 이력의 행 수를 확인하세요.")
        batch = rows[cursor:cursor + count]
        if len(batch) != count or any(len(entry) != len(headers) or entry[version_index] != version for entry in batch):
            raise HTTPException(503, "2026평가 저장 이력의 묶음을 확인하세요.")
        cursor += count
        if version in attempts:
            continue
        incoming = []
        fingerprint = row[version_index + 5]
        keys = set()
        for row in batch:
            if len(row) < len(headers) or row[:2] != ["2026", "2"]:
                break
            record = dict(zip(fields, row[2:version_index]))
            key = record_key(record)
            previous, count = row[version_index + 1:version_index + 3]
            if (
                count != str(len(batch)) or row[version_index + 5] != fingerprint
                or key in keys or records.get(key, {}).get("revision", "") != previous
            ):
                break
            keys.add(key)
            incoming.append((key, {**record, "revision": version}))
        accepted = len(incoming) == len(batch)
        attempts[version] = (fingerprint, accepted, incoming if accepted else [])
        if accepted:
            records.update(incoming)
    return records, attempts


def save_batch(ws, items, version, actor, headers, legacy_headers, fields):
    fingerprint = hashlib.sha256(
        json.dumps([actor, items], ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()
    records, attempts = read_history(ws.get_all_values(), headers, legacy_headers, fields)

    def check_receipt(attempt):
        stored_fingerprint, accepted, incoming = attempt
        if stored_fingerprint != fingerprint:
            raise HTTPException(409, "같은 저장 요청에 다른 내용이 들어왔습니다.")
        if not accepted:
            raise HTTPException(409, "다른 저장이 먼저 반영됐습니다. 입력을 복사한 뒤 최신본과 비교하세요.")
        return {"saved": len(incoming), "items": [record for _, record in incoming]}

    if version in attempts:
        return check_receipt(attempts[version])
    keys = [record_key(item) for item in items]
    if len(set(keys)) != len(items):
        raise HTTPException(400, "학생코드와 과목이 중복됩니다.")
    if any(records.get(key, {}).get("revision", "") != item["revision"] for key, item in zip(keys, items)):
        raise HTTPException(409, "최신 저장본과 다릅니다. 입력을 복사한 뒤 최신본과 비교하세요.")

    timestamp = now_kst().isoformat()
    ws.append_rows([
        ["2026", "2", *(item[field] for field in fields), version, item["revision"],
         str(len(items)), timestamp, actor, fingerprint]
        for item in items
    ], value_input_option="RAW", insert_data_option="INSERT_ROWS")
    # 서버가 여러 개여도 시트에 먼저 도착한 유효 묶음만 현재본이 된다.
    _, attempts = read_history(ws.get_all_values(), headers, legacy_headers, fields)
    if version not in attempts:
        raise HTTPException(503, "저장 결과를 아직 확인하지 못했습니다. 같은 내용으로 다시 저장하세요.")
    return check_receipt(attempts[version])
