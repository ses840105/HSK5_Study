"""Core backend domain services for HSK5_Study (datasets, quiz builder, SRS, dictation)."""

from __future__ import annotations

import copy
import json
import random
import re
import time
from pathlib import Path
from typing import Any

from backend.schemas import (
    normalize_difficulty,
    normalize_level,
    normalize_mode,
    normalize_subject,
)

BASE_DIR = Path(__file__).resolve().parent.parent

HSK_LEVEL_FILES = {
    "1": "hsk1.json",
    "2": "hsk2.json",
    "3": "hsk3.json",
    "4": "hsk4.json",
    "5": "hsk5.json",
    "6": "hsk6.json",
    "7-9": "hsk7-9.json",
}

HSK5_MODULAR_FILES = {
    "vocab": "hsk5_core_vocabulary.json",
    "colloc": "hsk5_collocations.json",
    "chengyu": "hsk5_chengyu.json",
    "cloze": "hsk5_cloze.json",
    "grammar": "hsk5_grammar.json",
    "listening": "hsk5_listening.json",
    "dictation": "hsk5_dictation.json",
    "reading": "hsk5_reading.json",
    "ox": "hsk5_ox.json",
}

IELTS_FILES = {
    "vocab": "ielts_vocab.json",
    "listening": "ielts_listening.json",
    "idioms": "ielts_idioms.json",
    "cloze": "ielts_cloze.json",
    "grammar": "ielts_grammar.json",
    "dictation": "ielts_dictation.json",
    "reading": "ielts_reading.json",
    "ox": "ielts_ox.json",
}

JLPT_COMBINED_FILES = {
    "vocab": "jlpt_vocab.json",
    "listening": "jlpt_listening.json",
    "idioms": "jlpt_idioms.json",
    "cloze": "jlpt_cloze.json",
    "grammar": "jlpt_grammar.json",
    "dictation": "jlpt_dictation.json",
    "reading": "jlpt_reading.json",
    "ox": "jlpt_ox.json",
}

MODE_TIME_LIMIT_MAP = {
    "reading": 300,
    "grammar": 60,
    "cloze": 60,
    "vocab": 30,
    "colloc": 30,
    "listening": 30,
    "chengyu": 30,
    "idioms": 30,
    "dictation": 30,
    "ox": 30,
    "mixed": 30,
}

DIFF_TIME_LIMIT_MAP = {
    "하": 30,
    "중": 60,
    "상": 300,
}

DICTATION_THRESHOLD_MAP = {
    "하": 70.0,
    "중": 75.0,
    "상": 80.0,
}


def _read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return copy.deepcopy(default)
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _item_identity(item: dict[str, Any]) -> str:
    return str(
        item.get("id")
        or item.get("word")
        or item.get("chengyu")
        or item.get("idiom")
        or item.get("question")
        or item.get("sentence")
        or ""
    )


def _merge_item_lists(base_list: list[dict[str, Any]], patch_list: list[dict[str, Any]]) -> list[dict[str, Any]]:
    result = [copy.deepcopy(it) for it in (base_list or []) if isinstance(it, dict)]
    idx_map: dict[str, int] = {}
    for idx, it in enumerate(result):
        ident = _item_identity(it)
        if ident:
            idx_map[ident] = idx
    for it in patch_list or []:
        if not isinstance(it, dict):
            continue
        ident = _item_identity(it)
        if ident and ident in idx_map:
            merged = dict(result[idx_map[ident]])
            merged.update(copy.deepcopy(it))
            result[idx_map[ident]] = merged
        else:
            if ident:
                idx_map[ident] = len(result)
            result.append(copy.deepcopy(it))
    return result


def _merge_dataset_obj(base_obj: dict[str, Any], patch_obj: dict[str, Any]) -> dict[str, Any]:
    merged = copy.deepcopy(base_obj or {})
    if not isinstance(patch_obj, dict):
        return merged
    for key, val in patch_obj.items():
        if isinstance(val, list):
            merged[key] = _merge_item_lists(merged.get(key) or [], val)
    return merged


def _load_custom_questions() -> dict[str, Any]:
    custom_path = BASE_DIR / "vocab" / "custom_questions.json"
    data = _read_json(custom_path, {})
    return data if isinstance(data, dict) else {}


def load_hsk_level_dataset(level: str = "5") -> dict[str, list[dict[str, Any]]]:
    lv = normalize_level("hsk", level)
    level_path = BASE_DIR / "vocab" / "levels" / HSK_LEVEL_FILES[lv]
    dataset = _read_json(level_path, {})
    if not isinstance(dataset, dict):
        dataset = {}

    if lv == "5":
        base_hsk5: dict[str, list[dict[str, Any]]] = {}
        for mode_key, fname in HSK5_MODULAR_FILES.items():
            raw_list = _read_json(BASE_DIR / "vocab" / fname, [])
            if isinstance(raw_list, list):
                base_hsk5[mode_key] = raw_list
        dataset = _merge_dataset_obj(base_hsk5, dataset)

    custom = _load_custom_questions()
    custom_hsk = (custom.get("hskLevels") or {}).get(lv)
    if isinstance(custom_hsk, dict):
        dataset = _merge_dataset_obj(dataset, custom_hsk)

    if not dataset.get("ox") and lv != "5":
        fallback_ox = _read_json(BASE_DIR / "vocab" / HSK5_MODULAR_FILES["ox"], [])
        if isinstance(fallback_ox, list):
            dataset["ox"] = fallback_ox

    return dataset


def load_ielts_dataset() -> dict[str, list[dict[str, Any]]]:
    dataset: dict[str, list[dict[str, Any]]] = {}
    for mode_key, fname in IELTS_FILES.items():
        raw_list = _read_json(BASE_DIR / "ielts" / fname, [])
        dataset[mode_key] = raw_list if isinstance(raw_list, list) else []

    custom = _load_custom_questions()
    custom_ielts = custom.get("ielts")
    if isinstance(custom_ielts, dict):
        dataset = _merge_dataset_obj(dataset, custom_ielts)

    dataset["chengyu"] = dataset.get("idioms", [])
    return dataset


def load_jlpt_level_dataset(level: str = "N2") -> dict[str, list[dict[str, Any]]]:
    lv = normalize_level("jlpt", level)
    if lv == "all":
        dataset: dict[str, list[dict[str, Any]]] = {}
        for mode_key, fname in JLPT_COMBINED_FILES.items():
            raw_list = _read_json(BASE_DIR / "jlpt" / fname, [])
            dataset[mode_key] = raw_list if isinstance(raw_list, list) else []
        dataset["chengyu"] = dataset.get("idioms", [])
        return dataset

    lv_path = BASE_DIR / "jlpt" / "levels" / f"jlpt_{lv.lower()}.json"
    dataset = _read_json(lv_path, {})
    if not isinstance(dataset, dict):
        dataset = {}

    custom = _load_custom_questions()
    custom_jlpt = (custom.get("jlptLevels") or {}).get(lv)
    if isinstance(custom_jlpt, dict):
        dataset = _merge_dataset_obj(dataset, custom_jlpt)

    idioms = dataset.get("idioms") or dataset.get("chengyu") or []
    dataset["idioms"] = idioms
    dataset["chengyu"] = idioms

    if not dataset.get("ox"):
        n2_data = _read_json(BASE_DIR / "jlpt" / "levels" / "jlpt_n2.json", {})
        fallback_ox = n2_data.get("ox") if isinstance(n2_data, dict) else None
        if not fallback_ox:
            fallback_ox = _read_json(BASE_DIR / "jlpt" / "jlpt_ox.json", [])
        dataset["ox"] = fallback_ox if isinstance(fallback_ox, list) else []

    return dataset


def load_subject_dataset(subject: str, level: str | None = None) -> tuple[str, str, dict[str, list[dict[str, Any]]]]:
    subj = normalize_subject(subject)
    lv = normalize_level(subj, level)
    if subj == "hsk":
        return subj, lv, load_hsk_level_dataset(lv)
    if subj == "jlpt":
        return subj, lv, load_jlpt_level_dataset(lv)
    return subj, lv, load_ielts_dataset()


def get_study_items(
    subject: str = "hsk",
    level: str | None = None,
    mode: str = "vocab",
    diff: str = "all",
) -> dict[str, Any]:
    subj, lv, dataset = load_subject_dataset(subject, level)
    norm_mode = normalize_mode(mode)
    norm_diff = normalize_difficulty(diff)

    if norm_mode == "mixed":
        items: list[dict[str, Any]] = []
        for sub_mode in ("vocab", "listening", "chengyu", "cloze", "reading", "grammar", "dictation", "ox"):
            items.extend(dataset.get(sub_mode) or [])
    else:
        key = norm_mode
        if subj in ("ielts", "jlpt") and norm_mode == "chengyu":
            key = "idioms"
        elif subj == "hsk" and norm_mode == "idioms":
            key = "chengyu"
        items = list(dataset.get(key) or [])
        if norm_mode == "dictation" and not items:
            items = list(dataset.get("vocab") or [])

    if norm_diff != "all":
        items = [it for it in items if it.get("difficulty") == norm_diff]

    return {
        "ok": True,
        "subject": subj,
        "level": lv,
        "mode": norm_mode,
        "diff": norm_diff,
        "count": len(items),
        "items": items,
    }


def _count_dataset_modes(dataset: dict[str, Any], modes: tuple[str, ...]) -> dict[str, int]:
    return {m: len(dataset.get(m) or []) for m in modes}


def get_study_stats() -> dict[str, Any]:
    hsk_modes = ("vocab", "colloc", "chengyu", "cloze", "grammar", "listening", "dictation", "reading", "ox")
    ielts_modes = ("vocab", "listening", "idioms", "cloze", "grammar", "dictation", "reading", "ox")
    jlpt_modes = ("vocab", "listening", "idioms", "cloze", "grammar", "dictation", "reading", "ox")

    hsk_levels: dict[str, dict[str, int]] = {}
    for lv in HSK_LEVEL_FILES:
        ds = load_hsk_level_dataset(lv)
        hsk_levels[lv] = _count_dataset_modes(ds, hsk_modes)

    jlpt_levels: dict[str, dict[str, int]] = {}
    for lv in ("N5", "N4", "N3", "N2", "N1"):
        ds = load_jlpt_level_dataset(lv)
        jlpt_levels[lv] = _count_dataset_modes(ds, jlpt_modes)

    ielts_ds = load_ielts_dataset()
    ielts_counts = _count_dataset_modes(ielts_ds, ielts_modes)

    hsk5_counts = hsk_levels["5"]
    jlpt_n2_counts = jlpt_levels["N2"]

    return {
        "ok": True,
        "hsk": hsk5_counts,
        "ielts": ielts_counts,
        "jlpt": jlpt_n2_counts,
        "hskLevels": hsk_levels,
        "jlptLevels": jlpt_levels,
        "totals": {
            "hsk": sum(sum(lv_map.values()) for lv_map in hsk_levels.values()),
            "hsk5": sum(hsk5_counts.values()),
            "ielts": sum(ielts_counts.values()),
            "jlpt": sum(sum(lv_map.values()) for lv_map in jlpt_levels.values()),
            "jlptN2": sum(jlpt_n2_counts.values()),
        },
    }


def get_question_time_limit(mode: str) -> int:
    raw = str(mode or "vocab").strip()
    lower = raw.lower()
    if lower in MODE_TIME_LIMIT_MAP:
        return MODE_TIME_LIMIT_MAP[lower]
    if raw in DIFF_TIME_LIMIT_MAP:
        return DIFF_TIME_LIMIT_MAP[raw]
    return 30


def build_item_key(subject: str, level: str, item: dict[str, Any]) -> str:
    main_id = (
        item.get("id")
        or item.get("word")
        or item.get("chengyu")
        or item.get("idiom")
        or str(item.get("question") or "")[:18]
        or str(item.get("sentence") or "")[:18]
    )
    if subject == "hsk":
        return f"hsk_{main_id}" if level == "5" else f"hsk{level}_{main_id}"
    if subject == "jlpt":
        return f"jlpt_{level}_{main_id}"
    return f"{subject}_{main_id}"


def _lookup_mastery_status(mastery: dict[str, Any], subject: str, level: str, item: dict[str, Any]) -> tuple[str, str]:
    key = build_item_key(subject, level, item)
    record = mastery.get(key)
    if record is None and item.get("id") is not None:
        raw_id = str(item["id"])
        if raw_id in mastery:
            record = mastery[raw_id]
    status = str((record or {}).get("status") or "new").lower()
    return key, status


def _resolve_grammar_answer(item: dict[str, Any]) -> str:
    options = item.get("options") or []
    if not isinstance(options, list) or not options:
        return str(item.get("answer") or "")
    ans = item.get("answer")
    if isinstance(ans, str) and ans in options:
        return ans
    try:
        num = int(ans)
        if 1 <= num <= len(options):
            return str(options[num - 1])
        if num == 0:
            return str(options[0])
    except (TypeError, ValueError):
        pass
    return str(options[0])


def _shape_question(
    subject: str,
    level: str,
    mode: str,
    item: dict[str, Any],
    item_key: str,
    is_review: bool,
    pool: list[dict[str, Any]],
    fallback_diff: str,
) -> dict[str, Any]:
    diff_val = item.get("difficulty") or (fallback_diff if fallback_diff != "all" else "중")
    if mode == "ox":
        ans = "X" if str(item.get("answer") or "O").strip().upper() == "X" else "O"
        return {
            "itemKey": item_key,
            "type": "ox",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": item.get("category") or f"⭕ {subject.upper()} OX 퀴즈",
            "chinese": item.get("question") or "",
            "pinyin": item.get("target") or item.get("pinyin") or "",
            "prompt": "위 설명 또는 문장이 맞으면 O, 틀리면 X를 고르세요.",
            "options": ["O", "X"],
            "answer": ans,
            "collocation": item.get("collocation") or item.get("target") or "-",
            "detail": item.get("explanation") or "",
            "example": item.get("example") or "",
            "translation": item.get("translation") or "",
            "speechText": item.get("speechText") or "",
            "postAnswerSpeechText": item.get("postAnswerSpeechText") or item.get("example") or "",
            "rawItem": item,
        }

    if mode == "vocab":
        meaning = item.get("meaning") or ""
        word = item.get("word") or ""
        wrong_pool = [p.get("meaning") for p in pool if p.get("meaning") and p.get("meaning") != meaning]
        distractors = random.sample(wrong_pool, min(3, len(wrong_pool)))
        options = [meaning] + distractors
        random.shuffle(options)
        return {
            "itemKey": item_key,
            "type": "vocab",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": f"{subject.upper()} 어휘 ({item.get('pos') or '단어'})",
            "chinese": word,
            "pinyin": item.get("pinyin") or "",
            "prompt": "다음 단어의 올바른 뜻을 고르세요.",
            "options": options,
            "answer": meaning,
            "collocation": item.get("collocation") or f"{word} ({item.get('pos') or '단어'})",
            "detail": item.get("explanation") or item.get("detail") or item.get("tip") or "",
            "example": item.get("example") or word,
            "translation": item.get("translation") or meaning,
            "speechText": word,
            "rawItem": item,
        }

    if mode in ("chengyu", "idioms"):
        expr = item.get("chengyu") or item.get("idiom") or item.get("word") or ""
        meaning = item.get("meaning") or ""
        wrong_pool = [p.get("meaning") for p in pool if p.get("meaning") and p.get("meaning") != meaning]
        distractors = random.sample(wrong_pool, min(3, len(wrong_pool)))
        options = [meaning] + distractors
        random.shuffle(options)
        return {
            "itemKey": item_key,
            "type": "chengyu_meaning",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": item.get("category") or "사자성어 / 관용구",
            "chinese": expr,
            "pinyin": item.get("pinyin") or "",
            "prompt": "다음 성어·관용구의 올바른 의미를 고르세요.",
            "options": options,
            "answer": meaning,
            "collocation": item.get("collocation") or expr,
            "detail": item.get("explanation") or item.get("detail") or "",
            "example": item.get("example") or item.get("sentence") or expr,
            "translation": item.get("translation") or meaning,
            "speechText": expr,
            "rawItem": item,
        }

    if mode == "grammar":
        opts = list(item.get("options") or [])
        ans = _resolve_grammar_answer(item)
        random.shuffle(opts)
        return {
            "itemKey": item_key,
            "type": "grammar",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": f"문법: {item.get('category') or ''}".strip(),
            "chinese": item.get("question") or "",
            "pinyin": "",
            "prompt": "문법 규칙과 어순에 맞는 가장 올바른 보기를 고르세요.",
            "options": opts,
            "answer": ans,
            "collocation": item.get("collocation") or item.get("category") or "",
            "detail": item.get("explanation") or item.get("detail") or "",
            "example": item.get("example") or ans,
            "translation": item.get("translation") or "",
            "speechText": "",
            "postAnswerSpeechText": item.get("example") or ans,
            "rawItem": item,
        }

    if mode == "cloze":
        opts = list(item.get("options") or [])
        random.shuffle(opts)
        return {
            "itemKey": item_key,
            "type": "cloze",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": item.get("category") or "빈칸 搭配 완성",
            "chinese": item.get("sentence") or "",
            "pinyin": "",
            "prompt": "문맥과 어휘 호응(搭配)을 고려하여 빈칸에 들어갈 말을 고르세요.",
            "options": opts,
            "answer": item.get("answer") or "",
            "collocation": item.get("collocation") or "",
            "detail": item.get("explanation") or "",
            "example": str(item.get("sentence") or "").replace("____", str(item.get("answer") or "")),
            "translation": item.get("translation") or "",
            "speechText": item.get("sentence") or "",
            "rawItem": item,
        }

    if mode == "listening":
        opts = list(item.get("options") or [])
        random.shuffle(opts)
        return {
            "itemKey": item_key,
            "type": "listening",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": item.get("category") or "실전 듣기",
            "chinese": item.get("question") or "",
            "pinyin": "",
            "prompt": "🎧 대화와 질문을 듣고 알맞은 답을 고르세요.",
            "options": opts,
            "answer": item.get("answer") or "",
            "dialogue": item.get("dialogue") or [],
            "collocation": item.get("collocation") or item.get("category") or "",
            "detail": item.get("tip") or item.get("explanation") or "",
            "example": item.get("audioText") or "",
            "translation": item.get("translation") or "",
            "speechText": item.get("audioText") or "",
            "rawItem": item,
        }

    if mode == "reading":
        opts = list(item.get("options") or [])
        random.shuffle(opts)
        return {
            "itemKey": item_key,
            "type": "reading",
            "isReview": is_review,
            "difficulty": diff_val,
            "category": item.get("category") or "장문 독해",
            "title": item.get("title") or "",
            "passage": item.get("passage") or "",
            "chinese": item.get("question") or "",
            "pinyin": "",
            "prompt": "지문을 읽고 가장 알맞은 보기를 고르세요.",
            "options": opts,
            "answer": item.get("answer") or "",
            "keySentence": item.get("keySentence") or "",
            "collocation": item.get("collocation") or "",
            "detail": item.get("explanation") or "",
            "example": item.get("keySentence") or item.get("title") or "",
            "translation": item.get("translation") or "",
            "speechText": item.get("passage") or "",
            "rawItem": item,
        }

    # dictation / fallback
    sentence = item.get("sentence") or item.get("example") or item.get("word") or ""
    return {
        "itemKey": item_key,
        "type": "dictation",
        "isReview": is_review,
        "difficulty": diff_val,
        "category": f"🎙️ {subject.upper()} 말하기 딕테이션",
        "chinese": sentence,
        "pinyin": item.get("pinyin") or item.get("phonetics") or "",
        "prompt": "원어민 문장을 듣고 따라 말하거나 입력하세요.",
        "options": [],
        "answer": sentence,
        "collocation": item.get("keyPoint") or sentence,
        "detail": item.get("explanation") or item.get("translation") or "",
        "example": sentence,
        "translation": item.get("translation") or item.get("meaning") or "",
        "speechText": sentence,
        "rawItem": item,
    }


def _split_tiers(items: list[dict[str, Any]], diff: str) -> list[list[dict[str, Any]]]:
    if diff == "all":
        return [list(items)]
    tier1 = [it for it in items if it.get("difficulty") == diff]
    if diff == "하":
        tier2 = [it for it in items if it.get("difficulty") == "중"]
        tier3 = [it for it in items if it.get("difficulty") not in ("하", "중")]
    elif diff == "상":
        tier2 = [it for it in items if it.get("difficulty") == "중"]
        tier3 = [it for it in items if it.get("difficulty") not in ("상", "중")]
    else:
        tier2 = [it for it in items if it.get("difficulty") in ("하", "상")]
        tier3 = [it for it in items if it.get("difficulty") not in ("하", "중", "상")]
    return [tier1, tier2, tier3]


def generate_quiz_session(
    subject: str = "hsk",
    level: str | None = None,
    mode: str = "vocab",
    diff: str = "all",
    count: int | str = 5,
    mastery: dict[str, Any] | None = None,
) -> dict[str, Any]:
    subj, lv, dataset = load_subject_dataset(subject, level)
    norm_mode = normalize_mode(mode)
    norm_diff = normalize_difficulty(diff)
    mastery_map = mastery if isinstance(mastery, dict) else {}

    target_count: int | str = 15 if norm_mode == "ox" else count
    timer_seconds = get_question_time_limit(norm_mode)

    if norm_mode == "mixed":
        sub_modes = ("vocab", "listening", "chengyu", "cloze", "reading", "grammar", "dictation", "ox")
        tagged_pool: list[tuple[str, dict[str, Any], list[dict[str, Any]]]] = []
        for sub_m in sub_modes:
            ds_key = "idioms" if (subj in ("ielts", "jlpt") and sub_m == "chengyu") else sub_m
            sub_items = list(dataset.get(ds_key) or [])
            for it in sub_items:
                tagged_pool.append((sub_m, it, sub_items))
        raw_pool = [entry[1] for entry in tagged_pool]
        mode_lookup = {id(entry[1]): (entry[0], entry[2]) for entry in tagged_pool}
    else:
        ds_key = norm_mode
        if subj in ("ielts", "jlpt") and norm_mode == "chengyu":
            ds_key = "idioms"
        elif subj == "hsk" and norm_mode == "idioms":
            ds_key = "chengyu"
        raw_pool = list(dataset.get(ds_key) or [])
        if norm_mode == "dictation" and not raw_pool:
            raw_pool = list(dataset.get("vocab") or [])
        mode_lookup = {id(it): (norm_mode, raw_pool) for it in raw_pool}

    tiers = _split_tiers(raw_pool, norm_diff)
    review_non_mastered: list[tuple[dict[str, Any], str]] = []
    fresh_non_mastered: list[tuple[dict[str, Any], str]] = []
    mastered_fallback: list[tuple[dict[str, Any], str]] = []
    seen_keys: set[str] = set()

    for tier in tiers:
        tier_reviews: list[tuple[dict[str, Any], str]] = []
        tier_fresh: list[tuple[dict[str, Any], str]] = []
        tier_mastered: list[tuple[dict[str, Any], str]] = []
        for it in tier:
            item_key, status = _lookup_mastery_status(mastery_map, subj, lv, it)
            if item_key in seen_keys:
                continue
            seen_keys.add(item_key)
            if status == "review":
                tier_reviews.append((it, item_key))
            elif status == "mastered":
                tier_mastered.append((it, item_key))
            else:
                tier_fresh.append((it, item_key))

        random.shuffle(tier_reviews)
        random.shuffle(tier_fresh)
        random.shuffle(tier_mastered)
        review_non_mastered.extend(tier_reviews)
        fresh_non_mastered.extend(tier_fresh)
        mastered_fallback.extend(tier_mastered)

    # SRS graduation rule: exclude mastered unless non-mastered pool is exhausted.
    # Review items always come first with isReview=True.
    ordered_candidates: list[tuple[dict[str, Any], str, bool]] = []
    for it, key in review_non_mastered:
        ordered_candidates.append((it, key, True))
    for it, key in fresh_non_mastered:
        ordered_candidates.append((it, key, False))

    need = len(raw_pool) if target_count == "all" else int(target_count)
    if len(ordered_candidates) < need:
        for it, key in mastered_fallback:
            ordered_candidates.append((it, key, False))

    selected = ordered_candidates[:need]
    questions = []
    for it, key, is_review in selected:
        item_mode, item_pool = mode_lookup[id(it)]
        questions.append(_shape_question(subj, lv, item_mode, it, key, is_review, item_pool, norm_diff))

    # Guarantee review items remain strictly at the front of the session
    review_qs = [q for q in questions if q["isReview"]]
    non_review_qs = [q for q in questions if not q["isReview"]]
    final_questions = review_qs + non_review_qs

    return {
        "ok": True,
        "subject": subj,
        "level": lv,
        "mode": norm_mode,
        "diff": norm_diff,
        "sessionCount": len(final_questions),
        "timerRule": {
            "mode": norm_mode,
            "seconds": timer_seconds,
            "unit": "seconds",
            "byDifficulty": dict(DIFF_TIME_LIMIT_MAP),
        },
        "questions": final_questions,
    }


def evaluate_srs_answer(
    item_key: str,
    is_correct: bool,
    current_record: dict[str, Any] | None = None,
) -> dict[str, Any]:
    key = str(item_key or "").strip()
    if not key:
        raise ValueError("'itemKey' is required.")

    prev = dict(current_record or {})
    prev_status = str(prev.get("status") or "new").lower()
    if prev_status not in ("new", "review", "mastered"):
        prev_status = "new"

    correct_count = int(prev.get("correctCount") or 0)
    wrong_count = int(prev.get("wrongCount") or 0)

    if is_correct:
        correct_count += 1
        new_status = "mastered"
    else:
        wrong_count += 1
        new_status = "review"

    delta = {"mastered": 0, "review": 0, "new": 0}
    if prev_status != new_status:
        delta[prev_status] -= 1
        delta[new_status] += 1

    record = {
        "correctCount": correct_count,
        "wrongCount": wrong_count,
        "status": new_status,
        "lastUpdated": int(time.time() * 1000),
    }

    return {
        "ok": True,
        "itemKey": key,
        "record": record,
        "summaryDelta": delta,
    }


_PUNCT_RE = re.compile(r"[，。！？、；：“”‘’「」『』（）().,!?;:\"'`~\-\s]+")
_CONTRACTION_PATTERNS = [
    (re.compile(r"\bdon't\b", re.IGNORECASE), "do not"),
    (re.compile(r"\bdoesn't\b", re.IGNORECASE), "does not"),
    (re.compile(r"\bdidn't\b", re.IGNORECASE), "did not"),
    (re.compile(r"\bwon't\b", re.IGNORECASE), "will not"),
    (re.compile(r"\bcan't\b", re.IGNORECASE), "cannot"),
    (re.compile(r"\bcannot\b", re.IGNORECASE), "cannot"),
    (re.compile(r"\bit's\b", re.IGNORECASE), "it is"),
    (re.compile(r"\bi'm\b", re.IGNORECASE), "i am"),
    (re.compile(r"\bthey're\b", re.IGNORECASE), "they are"),
    (re.compile(r"\bwe're\b", re.IGNORECASE), "we are"),
    (re.compile(r"\byou're\b", re.IGNORECASE), "you are"),
    (re.compile(r"\bhe's\b", re.IGNORECASE), "he is"),
    (re.compile(r"\bshe's\b", re.IGNORECASE), "she is"),
    (re.compile(r"\bthat's\b", re.IGNORECASE), "that is"),
    (re.compile(r"\bthere's\b", re.IGNORECASE), "there is"),
    (re.compile(r"\bisn't\b", re.IGNORECASE), "is not"),
    (re.compile(r"\baren't\b", re.IGNORECASE), "are not"),
    (re.compile(r"\bwasn't\b", re.IGNORECASE), "was not"),
    (re.compile(r"\bweren't\b", re.IGNORECASE), "were not"),
    (re.compile(r"\bhaven't\b", re.IGNORECASE), "have not"),
    (re.compile(r"\bhasn't\b", re.IGNORECASE), "has not"),
    (re.compile(r"\bshouldn't\b", re.IGNORECASE), "should not"),
    (re.compile(r"\bwouldn't\b", re.IGNORECASE), "would not"),
    (re.compile(r"\bcouldn't\b", re.IGNORECASE), "could not"),
]

_EN_WORD_MAP = {
    "1": "one",
    "2": "two",
    "3": "three",
    "4": "four",
    "5": "five",
    "6": "six",
    "7": "seven",
    "8": "eight",
    "9": "nine",
    "10": "ten",
    "travelling": "traveling",
    "practise": "practice",
    "programme": "program",
    "organisation": "organization",
    "colour": "color",
    "favourite": "favorite",
    "transport": "transportation",
}


def _normalize_cjk_text(text: str, target_ref: str = "") -> str:
    cleaned = _PUNCT_RE.sub("", text or "")
    num_map = [
        ("2", "两" if "两" in target_ref else "二"),
        ("1", "一"),
        ("3", "三"),
        ("4", "四"),
        ("5", "五"),
        ("6", "六"),
        ("7", "七"),
        ("8", "八"),
        ("9", "九"),
        ("10", "十"),
    ]
    for digit, hanzi in num_map:
        if hanzi in target_ref and digit in cleaned:
            cleaned = cleaned.replace(digit, hanzi)

    homophones = {
        "她": "他",
        "它": "他",
        "地": "的",
        "得": "的",
        "作": "做",
    }
    return "".join(homophones.get(ch, ch) for ch in cleaned)


def _tokenize_english(text: str) -> list[str]:
    norm = (text or "").replace("’", "'").replace("-", " ")
    for pat, repl in _CONTRACTION_PATTERNS:
        norm = pat.sub(repl, norm)
    tokens: list[str] = []
    for raw_w in norm.strip().split():
        clean_w = re.sub(r"^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$", "", raw_w).lower()
        if clean_w:
            tokens.append(_EN_WORD_MAP.get(clean_w, clean_w))
    return tokens


def _lcs_length(seq_a: list[str], seq_b: list[str]) -> int:
    n, m = len(seq_a), len(seq_b)
    if n == 0 or m == 0:
        return 0
    dp = [0] * (m + 1)
    for i in range(1, n + 1):
        prev = 0
        for j in range(1, m + 1):
            temp = dp[j]
            if seq_a[i - 1] == seq_b[j - 1]:
                dp[j] = prev + 1
            else:
                if dp[j - 1] > dp[j]:
                    dp[j] = dp[j - 1]
            prev = temp
    return dp[m]


def score_dictation(
    expected: str,
    spoken: str,
    lang: str = "hsk",
    difficulty: str = "하",
) -> dict[str, Any]:
    norm_lang = str(lang or "hsk").strip().lower()
    threshold = float(DICTATION_THRESHOLD_MAP.get(difficulty, 75.0))

    if norm_lang in ("hsk", "jlpt", "zh", "ja"):
        raw_target = _PUNCT_RE.sub("", expected or "")
        norm_expected = _normalize_cjk_text(expected, raw_target)
        norm_spoken = _normalize_cjk_text(spoken, raw_target)
        t_tokens = list(norm_expected)
        s_tokens = list(norm_spoken)
    else:
        t_tokens = _tokenize_english(expected)
        s_tokens = _tokenize_english(spoken)
        norm_expected = " ".join(t_tokens)
        norm_spoken = " ".join(s_tokens)

    lcs_len = _lcs_length(t_tokens, s_tokens)
    denom = max(len(t_tokens), len(s_tokens), 1)
    similarity = round((lcs_len / denom) * 100.0, 2) if (t_tokens or s_tokens) else 0.0
    passed = similarity >= threshold

    return {
        "ok": True,
        "similarity": similarity,
        "threshold": threshold,
        "passed": passed,
        "normalizedExpected": norm_expected,
        "normalizedSpoken": norm_spoken,
    }
