"""In-process REST API router for HSK5_Study (/api/*)."""

from __future__ import annotations

import urllib.parse
from typing import Any

from backend.schemas import (
    DictationScoreRequest,
    QuizGenerateRequest,
    SrsEvaluateRequest,
    StudyItemsResponse,
)
from backend.services import (
    evaluate_srs_answer,
    generate_quiz_session,
    get_study_items,
    get_study_stats,
    score_dictation,
)

SERVICE_VERSION = "2.0.0"
SERVICE_NAME = "hsk5-study-api"
SUPPORTED_SUBJECTS = ["hsk", "ielts", "jlpt"]


def _normalize_query(raw_query: dict[str, Any] | None, inline_query: str = "") -> dict[str, str]:
    merged: dict[str, str] = {}
    if inline_query:
        for k, vals in urllib.parse.parse_qs(inline_query).items():
            if vals:
                merged[str(k)] = str(vals[0])
    if isinstance(raw_query, dict):
        for k, v in raw_query.items():
            if isinstance(v, (list, tuple)):
                if v:
                    merged[str(k)] = str(v[0])
            elif v is not None:
                merged[str(k)] = str(v)
    return merged


def dispatch_api(
    method: str,
    path: str,
    query: dict[str, Any] | None = None,
    body: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    """Dispatch an HTTP-like REST API call without binding sockets."""
    http_method = str(method or "GET").strip().upper()
    parsed = urllib.parse.urlparse(str(path or "/"))
    clean_path = parsed.path.rstrip("/") or "/"
    q = _normalize_query(query, parsed.query)

    try:
        if clean_path == "/api/health":
            if http_method != "GET":
                return 405, {"ok": False, "error": f"Method {http_method} not allowed for {clean_path}"}
            return 200, {
                "ok": True,
                "service": SERVICE_NAME,
                "version": SERVICE_VERSION,
                "subjects": list(SUPPORTED_SUBJECTS),
            }

        if clean_path == "/api/study/stats":
            if http_method != "GET":
                return 405, {"ok": False, "error": f"Method {http_method} not allowed for {clean_path}"}
            return 200, get_study_stats()

        if clean_path == "/api/study/items":
            if http_method != "GET":
                return 405, {"ok": False, "error": f"Method {http_method} not allowed for {clean_path}"}
            res = get_study_items(
                subject=q.get("subject", "hsk"),
                level=q.get("level"),
                mode=q.get("mode", "vocab"),
                diff=q.get("diff", "all"),
            )
            validated = StudyItemsResponse(
                subject=res["subject"],
                level=res["level"],
                mode=res["mode"],
                diff=res["diff"],
                count=res["count"],
                items=res["items"],
                ok=True,
            )
            return 200, validated.to_dict()

        if clean_path == "/api/quiz/generate":
            if http_method != "POST":
                return 405, {"ok": False, "error": f"Method {http_method} not allowed for {clean_path}"}
            req = QuizGenerateRequest.from_dict(body)
            res = generate_quiz_session(
                subject=req.subject,
                level=req.level,
                mode=req.mode,
                diff=req.diff,
                count=req.count,
                mastery=req.mastery,
            )
            return 200, res

        if clean_path == "/api/srs/evaluate":
            if http_method != "POST":
                return 405, {"ok": False, "error": f"Method {http_method} not allowed for {clean_path}"}
            req = SrsEvaluateRequest.from_dict(body)
            res = evaluate_srs_answer(
                item_key=req.itemKey,
                is_correct=req.isCorrect,
                current_record=req.currentRecord,
            )
            return 200, res

        if clean_path == "/api/dictation/score":
            if http_method != "POST":
                return 405, {"ok": False, "error": f"Method {http_method} not allowed for {clean_path}"}
            req = DictationScoreRequest.from_dict(body)
            res = score_dictation(
                expected=req.expected,
                spoken=req.spoken,
                lang=req.lang,
                difficulty=req.difficulty,
            )
            return 200, res

        return 404, {"ok": False, "error": f"Unknown API endpoint: {clean_path}"}

    except ValueError as exc:
        return 400, {"ok": False, "error": str(exc)}
    except FileNotFoundError as exc:
        return 404, {"ok": False, "error": str(exc)}
    except Exception as exc:  # pragma: no cover - defensive guard
        return 500, {"ok": False, "error": f"Internal API error: {exc}"}
