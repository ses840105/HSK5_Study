"""Dataclasses and request/response validation schemas for HSK5_Study REST API."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any

VALID_SUBJECTS = ("hsk", "ielts", "jlpt")
VALID_DIFFICULTIES = ("all", "하", "중", "상")
VALID_MODES = (
    "vocab",
    "colloc",
    "grammar",
    "listening",
    "chengyu",
    "idioms",
    "cloze",
    "reading",
    "dictation",
    "ox",
    "mixed",
)


def normalize_subject(subject: Any) -> str:
    val = str(subject or "hsk").strip().lower()
    if val not in VALID_SUBJECTS:
        raise ValueError(f"Unsupported subject '{subject}'. Expected one of {VALID_SUBJECTS}.")
    return val


def normalize_mode(mode: Any) -> str:
    val = str(mode or "vocab").strip().lower()
    if val not in VALID_MODES:
        raise ValueError(f"Unsupported mode '{mode}'. Expected one of {VALID_MODES}.")
    return val


def normalize_difficulty(diff: Any) -> str:
    if diff is None or str(diff).strip() == "":
        return "all"
    val = str(diff).strip()
    if val not in VALID_DIFFICULTIES:
        raise ValueError(f"Unsupported difficulty '{diff}'. Expected one of {VALID_DIFFICULTIES}.")
    return val


def normalize_level(subject: str, level: Any) -> str:
    if subject == "hsk":
        if level is None or str(level).strip() == "":
            return "5"
        raw = str(level).strip().lower().replace("hsk", "").replace("~", "-")
        if raw in ("1", "2", "3", "4", "5", "6", "7-9"):
            return raw
        raise ValueError(f"Unsupported HSK level '{level}'. Expected 1..6 or 7-9.")
    if subject == "jlpt":
        if level is None or str(level).strip() == "":
            return "N2"
        raw = str(level).strip().upper()
        if raw == "ALL":
            return "all"
        if raw in ("N5", "N4", "N3", "N2", "N1"):
            return raw
        raise ValueError(f"Unsupported JLPT level '{level}'. Expected N5..N1 or all.")
    return "ielts"


@dataclass
class StudyItemsResponse:
    subject: str
    level: str
    mode: str
    diff: str
    count: int
    items: list[dict[str, Any]]
    ok: bool = True

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class QuizGenerateRequest:
    subject: str = "hsk"
    level: str = "5"
    mode: str = "vocab"
    diff: str = "all"
    count: int | str = 5
    mastery: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "QuizGenerateRequest":
        payload = data if isinstance(data, dict) else {}
        subject = normalize_subject(payload.get("subject", "hsk"))
        level = normalize_level(subject, payload.get("level"))
        mode = normalize_mode(payload.get("mode", "vocab"))
        diff = normalize_difficulty(payload.get("diff", "all"))

        raw_count = payload.get("count", 5)
        if isinstance(raw_count, str) and raw_count.strip().lower() == "all":
            count: int | str = "all"
        else:
            try:
                count = int(raw_count)
            except (TypeError, ValueError) as exc:
                raise ValueError(f"Invalid quiz count '{raw_count}'.") from exc
            if count <= 0:
                raise ValueError("Quiz count must be a positive integer or 'all'.")

        mastery = payload.get("mastery") or {}
        if not isinstance(mastery, dict):
            raise ValueError("'mastery' must be an object mapping itemKey -> record.")

        return cls(
            subject=subject,
            level=level,
            mode=mode,
            diff=diff,
            count=count,
            mastery=mastery,
        )


@dataclass
class SrsEvaluateRequest:
    itemKey: str
    isCorrect: bool
    currentRecord: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "SrsEvaluateRequest":
        if not isinstance(data, dict):
            raise ValueError("Request body must be a JSON object.")
        item_key = str(data.get("itemKey") or "").strip()
        if not item_key:
            raise ValueError("'itemKey' is required and must be a non-empty string.")
        if "isCorrect" not in data or not isinstance(data["isCorrect"], bool):
            raise ValueError("'isCorrect' is required and must be a boolean.")
        current_record = data.get("currentRecord") or {}
        if not isinstance(current_record, dict):
            raise ValueError("'currentRecord' must be an object when provided.")
        return cls(
            itemKey=item_key,
            isCorrect=data["isCorrect"],
            currentRecord=current_record,
        )


@dataclass
class DictationScoreRequest:
    expected: str
    spoken: str
    lang: str = "hsk"
    difficulty: str = "하"

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "DictationScoreRequest":
        if not isinstance(data, dict):
            raise ValueError("Request body must be a JSON object.")
        if "expected" not in data or not isinstance(data["expected"], str):
            raise ValueError("'expected' is required and must be a string.")
        if "spoken" not in data or not isinstance(data["spoken"], str):
            raise ValueError("'spoken' is required and must be a string.")
        lang = str(data.get("lang") or "hsk").strip().lower()
        if lang not in ("hsk", "ielts", "jlpt", "en", "zh", "ja"):
            raise ValueError(f"Unsupported dictation language '{lang}'.")
        difficulty = str(data.get("difficulty") or "하").strip()
        if difficulty not in ("하", "중", "상"):
            raise ValueError(f"Unsupported dictation difficulty '{difficulty}'. Expected 하, 중, or 상.")
        return cls(
            expected=data["expected"],
            spoken=data["spoken"],
            lang=lang,
            difficulty=difficulty,
        )
