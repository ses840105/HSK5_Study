#!/usr/bin/env python3
"""HSK5_Study 2-Gate Architecture Validation Suite (Headless, Zero Socket Binding)."""

from __future__ import annotations

import os
import re
import subprocess
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend.api_server import dispatch_api
from backend.services import get_question_time_limit


class ValidationRunner:
    def __init__(self) -> None:
        self.passed = 0
        self.failed = 0
        self.logs: list[str] = []

    def check(self, gate: str, label: str, condition: bool, detail: str = "") -> None:
        if condition:
            self.passed += 1
            self.logs.append(f"  [PASS] [{gate}] {label}")
        else:
            self.failed += 1
            suffix = f" ({detail})" if detail else ""
            self.logs.append(f"  [FAIL] [{gate}] {label}{suffix}")


def run_gate_1(runner: ValidationRunner) -> None:
    gate = "Gate 1"

    # 1. GET /api/health
    status, health = dispatch_api("GET", "/api/health", {}, None)
    runner.check(
        gate,
        "GET /api/health returns 200 with service metadata & 3 subjects",
        status == 200
        and health.get("ok") is True
        and health.get("service") == "hsk5-study-api"
        and health.get("version") == "2.0.0"
        and health.get("subjects") == ["hsk", "ielts", "jlpt"],
        f"got status={status}, body={health}",
    )

    # 2. GET /api/study/stats
    status, stats = dispatch_api("GET", "/api/study/stats", {}, None)
    runner.check(
        gate,
        "GET /api/study/stats returns dataset counts across hsk, ielts, jlpt",
        status == 200
        and stats.get("ok") is True
        and stats.get("hsk", {}).get("vocab", 0) > 0
        and stats.get("ielts", {}).get("vocab", 0) > 0
        and stats.get("jlpt", {}).get("vocab", 0) > 0
        and len(stats.get("hskLevels", {})) == 7
        and len(stats.get("jlptLevels", {})) == 5,
        f"got status={status}, totals={stats.get('totals')}",
    )

    # 3. GET /api/study/items across hsk, ielts, jlpt + difficulty filtering + errors
    for subj, lv, mode, diff in [
        ("hsk", "5", "vocab", "all"),
        ("hsk", "1", "grammar", "all"),
        ("hsk", "7-9", "vocab", "상"),
        ("ielts", "ielts", "idioms", "all"),
        ("jlpt", "N5", "vocab", "all"),
        ("jlpt", "N2", "ox", "all"),
        ("jlpt", "N1", "reading", "상"),
    ]:
        st, res = dispatch_api(
            "GET",
            "/api/study/items",
            {"subject": subj, "level": lv, "mode": mode, "diff": diff},
            None,
        )
        ok_items = st == 200 and res.get("ok") is True and res.get("count", 0) > 0 and len(res["items"]) == res["count"]
        if diff != "all" and ok_items:
            ok_items = all(it.get("difficulty") == diff for it in res["items"])
        runner.check(
            gate,
            f"GET /api/study/items subject={subj} level={lv} mode={mode} diff={diff} -> {res.get('count')} items",
            ok_items,
            f"status={st}",
        )

    st_bad, _ = dispatch_api("GET", "/api/study/items", {"subject": "unknown"}, None)
    st_404, _ = dispatch_api("GET", "/api/nonexistent", {}, None)
    runner.check(gate, "Invalid subject returns 400 and unknown route returns 404", st_bad == 400 and st_404 == 404)

    # 4. Timer rules
    runner.check(
        gate,
        "Mode timer rules: reading=300s, grammar/cloze=60s, vocab/listening/chengyu/idioms/dictation/ox/mixed=30s",
        get_question_time_limit("reading") == 300
        and get_question_time_limit("grammar") == 60
        and get_question_time_limit("cloze") == 60
        and all(
            get_question_time_limit(m) == 30
            for m in ("vocab", "listening", "chengyu", "idioms", "dictation", "ox", "mixed")
        ),
    )

    # 5. POST /api/quiz/generate (SRS graduation + review priority + OX 15 unshuffled)
    st_ox, ox_res = dispatch_api(
        "POST",
        "/api/quiz/generate",
        {},
        {"subject": "hsk", "level": "5", "mode": "ox", "diff": "all", "count": 5, "mastery": {}},
    )
    ox_questions = ox_res.get("questions", [])
    runner.check(
        gate,
        "POST /api/quiz/generate mode='ox' enforces sessionCount=15 & unshuffled ['O','X'] options",
        st_ox == 200
        and ox_res.get("sessionCount") == 15
        and len(ox_questions) == 15
        and ox_res.get("timerRule", {}).get("seconds") == 30
        and all(q.get("options") == ["O", "X"] for q in ox_questions),
        f"sessionCount={ox_res.get('sessionCount')}",
    )

    # Build mastery map using real keys from HSK5 ox
    mastery_map = {}
    review_key = ox_questions[3]["itemKey"]
    mastered_key = ox_questions[7]["itemKey"]
    mastery_map[review_key] = {"status": "review", "correctCount": 0, "wrongCount": 1}
    mastery_map[mastered_key] = {"status": "mastered", "correctCount": 2, "wrongCount": 0}

    st_srs_q, srs_q_res = dispatch_api(
        "POST",
        "/api/quiz/generate",
        {},
        {"subject": "hsk", "level": "5", "mode": "vocab", "diff": "all", "count": 5, "mastery": {}},
    )
    vocab_qs = srs_q_res.get("questions", [])
    # Pull full HSK5 vocab pool keys to test exclusion + exhaustion fallback
    _, all_vocab_res = dispatch_api("GET", "/api/study/items", {"subject": "hsk", "level": "5", "mode": "vocab", "diff": "all"}, None)
    all_vocab = all_vocab_res["items"]
    from backend.services import build_item_key

    v_keys = [build_item_key("hsk", "5", it) for it in all_vocab]
    v_mastery = {k: {"status": "mastered", "correctCount": 1, "wrongCount": 0} for k in v_keys[2:]}
    v_mastery[v_keys[0]] = {"status": "review", "correctCount": 0, "wrongCount": 2}
    # v_keys[1] stays fresh; only 2 non-mastered exist vs 101 mastered
    _, srs_filtered = dispatch_api(
        "POST",
        "/api/quiz/generate",
        {},
        {"subject": "hsk", "level": "5", "mode": "vocab", "diff": "all", "count": 2, "mastery": v_mastery},
    )
    filt_qs = srs_filtered.get("questions", [])
    runner.check(
        gate,
        "SRS filter prioritizes review item first (isReview=True) and excludes mastered when pool sufficient",
        len(filt_qs) == 2
        and filt_qs[0]["itemKey"] == v_keys[0]
        and filt_qs[0]["isReview"] is True
        and filt_qs[1]["itemKey"] == v_keys[1]
        and filt_qs[1]["isReview"] is False,
        f"got={[ (q['itemKey'], q['isReview']) for q in filt_qs ]}",
    )

    # Pool exhausted -> fallback returns mastered items instead of empty
    all_mastered = {k: {"status": "mastered", "correctCount": 1, "wrongCount": 0} for k in v_keys}
    _, exhausted_res = dispatch_api(
        "POST",
        "/api/quiz/generate",
        {},
        {"subject": "hsk", "level": "5", "mode": "reading", "diff": "all", "count": 3, "mastery": all_mastered},
    )
    runner.check(
        gate,
        "Exhausted SRS pool falls back safely and reading timerRule=300s",
        exhausted_res.get("sessionCount") == 3
        and exhausted_res.get("timerRule", {}).get("seconds") == 300,
    )

    # 6. POST /api/srs/evaluate
    st_e1, eval_ok = dispatch_api(
        "POST",
        "/api/srs/evaluate",
        {},
        {"itemKey": "hsk_hv_01", "isCorrect": True, "currentRecord": {"correctCount": 0, "wrongCount": 1, "status": "review"}},
    )
    st_e2, eval_wrong = dispatch_api(
        "POST",
        "/api/srs/evaluate",
        {},
        {"itemKey": "hsk_hv_02", "isCorrect": False, "currentRecord": {}},
    )
    runner.check(
        gate,
        "POST /api/srs/evaluate transitions review->mastered & new->review with summaryDelta",
        st_e1 == 200
        and eval_ok["record"]["status"] == "mastered"
        and eval_ok["record"]["correctCount"] == 1
        and eval_ok["summaryDelta"] == {"mastered": 1, "review": -1, "new": 0}
        and st_e2 == 200
        and eval_wrong["record"]["status"] == "review"
        and eval_wrong["record"]["wrongCount"] == 1
        and eval_wrong["summaryDelta"] == {"mastered": 0, "review": 1, "new": -1},
    )

    # 7. POST /api/dictation/score
    st_d1, d_zh = dispatch_api(
        "POST",
        "/api/dictation/score",
        {},
        {"expected": "她很好。", "spoken": "他很好", "lang": "hsk", "difficulty": "하"},
    )
    st_d2, d_en = dispatch_api(
        "POST",
        "/api/dictation/score",
        {},
        {"expected": "Don't stop now!", "spoken": "do not stop now", "lang": "ielts", "difficulty": "상"},
    )
    st_d3, d_fail = dispatch_api(
        "POST",
        "/api/dictation/score",
        {},
        {"expected": "我们必须采取有效措施。", "spoken": "我们", "lang": "hsk", "difficulty": "중"},
    )
    runner.check(
        gate,
        "POST /api/dictation/score normalizes homophones/contractions and enforces thresholds (70/75/80)",
        st_d1 == 200
        and d_zh["similarity"] == 100.0
        and d_zh["threshold"] == 70.0
        and d_zh["passed"] is True
        and st_d2 == 200
        and d_en["similarity"] == 100.0
        and d_en["threshold"] == 80.0
        and d_en["passed"] is True
        and st_d3 == 200
        and d_fail["threshold"] == 75.0
        and d_fail["passed"] is False,
        f"zh={d_zh}, en={d_en}, fail={d_fail}",
    )


def _parse_write_allowed(md_text: str) -> list[str]:
    match = re.search(r"### Write Allowed\s*\n(.*?)(?:\n###|\n##|\Z)", md_text, re.DOTALL)
    if not match:
        return []
    paths: list[str] = []
    for line in match.group(1).splitlines():
        m = re.match(r"^\s*-\s+`([^`]+)`", line)
        if m:
            paths.append(m.group(1).strip())
    return paths


def run_gate_2(runner: ValidationRunner) -> None:
    gate = "Gate 2"

    # 1. CONTRACT.md
    contract_path = BASE_DIR / "CONTRACT.md"
    contract_text = contract_path.read_text(encoding="utf-8") if contract_path.exists() else ""
    runner.check(
        gate,
        "CONTRACT.md exists with all 5 architectural sections & 6 endpoints",
        bool(contract_text)
        and all(
            token in contract_text
            for token in (
                "/api/health",
                "/api/study/stats",
                "/api/study/items",
                "/api/quiz/generate",
                "/api/srs/evaluate",
                "/api/dictation/score",
                "UI = f(State)",
                "@media (max-width: 480px)",
                "lead-architect",
                "validation-qa-agent",
            )
        ),
    )

    # 2. 6 subagent markdown specs & exclusive write ownership
    agent_names = [
        "lead-architect.md",
        "backend-logic-agent.md",
        "frame-html-agent.md",
        "style-design-agent.md",
        "frontend-dom-agent.md",
        "validation-qa-agent.md",
    ]
    ownership_map: dict[str, str] = {}
    all_agents_valid = True
    overlaps: list[str] = []

    for fname in agent_names:
        fpath = BASE_DIR / "_agents" / "agents" / fname
        if not fpath.exists():
            all_agents_valid = False
            overlaps.append(f"missing:{fname}")
            continue
        txt = fpath.read_text(encoding="utf-8")
        has_sections = all(s in txt for s in ("## Role", "### Write Allowed", "### Forbidden", "## Upstream Contract", "## Verification Gate", "CONTRACT.md"))
        if not has_sections:
            all_agents_valid = False
            overlaps.append(f"incomplete:{fname}")
        allowed = _parse_write_allowed(txt)
        if not allowed:
            all_agents_valid = False
            overlaps.append(f"empty_allowed:{fname}")
        for p in allowed:
            if p in ownership_map:
                overlaps.append(f"{p} ({ownership_map[p]} vs {fname})")
            else:
                ownership_map[p] = fname

    runner.check(
        gate,
        "All 6 _agents/agents/*.md specs exist with strictly non-overlapping Write Allowed ownership",
        all_agents_valid and len(overlaps) == 0,
        ", ".join(overlaps),
    )

    # 3. Synced rules & AGENTS.md
    r1 = BASE_DIR / "_agents" / "rules" / "hsk5-architecture.md"
    r2 = BASE_DIR / ".agents" / "rules" / "hsk5-architecture.md"
    agents_md = BASE_DIR / "AGENTS.md"
    runner.check(
        gate,
        "_agents/rules & .agents/rules synced and AGENTS.md updated with Contract-First v2.0",
        r1.exists()
        and r2.exists()
        and r1.read_text(encoding="utf-8") == r2.read_text(encoding="utf-8")
        and agents_md.exists()
        and "Contract-First REST API + Frame/Style/DOM + 2-Gate Validation Architecture" in agents_md.read_text(encoding="utf-8"),
    )

    # 4. index.html Frame & Asset Linking
    html_text = (BASE_DIR / "index.html").read_text(encoding="utf-8")
    required_assets = [
        'href="frontend/tokens.css"',
        'href="frontend/style.css"',
        'href="style.css"',
        'src="frontend/store.js"',
        'src="frontend/api.js"',
        'src="frontend/ui.js"',
        'src="app.js"',
    ]
    required_ids = [
        "auth-container",
        "setup-view",
        "quiz-view",
        "study-view",
        "result-view",
        "history-modal",
        "json-modal",
        "lang-hsk-btn",
        "lang-ielts-btn",
        "lang-jlpt-btn",
        "start-btn",
        "options-list",
        "quiz-timer-badge",
        "srs-mastered-count",
        "srs-review-count",
        "srs-new-count",
        "flashcard",
    ]
    missing_assets = [a for a in required_assets if a not in html_text]
    missing_ids = [i for i in required_ids if f'id="{i}"' not in html_text]
    ordered_styles = (
        html_text.index('href="frontend/tokens.css"')
        < html_text.index('href="frontend/style.css"')
        < html_text.index('href="style.css"')
    )
    ordered_scripts = (
        html_text.index('src="frontend/store.js"')
        < html_text.index('src="frontend/api.js"')
        < html_text.index('src="frontend/ui.js"')
        < html_text.index('src="app.js"')
    )
    runner.check(
        gate,
        "index.html preserves all Frame DOM IDs and loads frontend CSS/JS in deterministic order",
        not missing_assets and not missing_ids and ordered_styles and ordered_scripts,
        f"missing_assets={missing_assets}, missing_ids={missing_ids}",
    )

    # 5. CSS Tokens & Responsive Rules
    tokens_css = (BASE_DIR / "frontend" / "tokens.css").read_text(encoding="utf-8")
    front_style_css = (BASE_DIR / "frontend" / "style.css").read_text(encoding="utf-8")
    req_tokens = [
        "--primary",
        "--primary-dark",
        "--success",
        "--danger",
        "--warning",
        "--bg-body",
        "--bg-card",
        "--text-main",
        "--text-muted",
        "--border-color",
        "--radius-lg",
        "--radius-md",
        "--shadow-card",
    ]
    missing_tokens = [t for t in req_tokens if f"{t}:" not in tokens_css]
    runner.check(
        gate,
        "frontend/tokens.css & frontend/style.css define required CSS tokens & @media (max-width: 480px)",
        not missing_tokens and "@media (max-width: 480px)" in front_style_css and ".arch-api-badge" in front_style_css,
        f"missing_tokens={missing_tokens}",
    )

    # 6. node --check syntax across JS modules
    js_targets = [
        BASE_DIR / "frontend" / "store.js",
        BASE_DIR / "frontend" / "api.js",
        BASE_DIR / "frontend" / "ui.js",
        BASE_DIR / "app.js",
        BASE_DIR / "auth.js",
    ]
    syntax_failures = []
    for js_path in js_targets:
        proc = subprocess.run(["node", "--check", str(js_path)], capture_output=True, text=True)
        if proc.returncode != 0:
            syntax_failures.append(f"{js_path.name}: {proc.stderr.strip()}")
    runner.check(
        gate,
        "node --check syntax passed on frontend/store.js, api.js, ui.js, app.js, auth.js",
        len(syntax_failures) == 0,
        "; ".join(syntax_failures),
    )

    # 7. Node subprocess check for frontend/store.js, frontend/api.js, frontend/ui.js
    node_test_script = """
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const vm = require('vm');

const rootDir = %s;
const HSKStore = require(path.join(rootDir, 'frontend', 'store.js'));
const HSKApiClient = require(path.join(rootDir, 'frontend', 'api.js'));
const HSKDomUI = require(path.join(rootDir, 'frontend', 'ui.js'));

async function main() {
  // Store transitions
  const store = HSKStore.createStore();
  let notifications = 0;
  const mockAttrs = {};
  const mockBadge = { textContent: '' };
  const mockDoc = {
    body: { setAttribute: (k, v) => { mockAttrs[k] = v; } },
    getElementById: (id) => (id === 'arch-api-badge' ? mockBadge : null)
  };
  const unsub = HSKDomUI.bindStoreToDom(store, mockDoc);
  store.subscribe(() => { notifications++; });

  assert.strictEqual(mockAttrs['data-subject'], 'hsk');
  assert.strictEqual(mockAttrs['data-ui-lang'], 'ko');
  assert.strictEqual(mockAttrs['data-api-mode'], 'static');

  store.dispatch({ type: 'SET_SUBJECT', payload: 'jlpt' });
  store.dispatch({ type: 'SET_LEVEL', payload: { subject: 'jlpt', level: 'N1' } });
  store.dispatch({ type: 'SET_UI_LANG', payload: 'ja' });
  store.dispatch({ type: 'SET_NAV_MODE', payload: 'study' });
  store.dispatch({ type: 'SET_API_MODE', payload: 'rest' });
  store.dispatch({ type: 'SET_SRS_SUMMARY', payload: { mastered: 12, review: 3, newCount: 45 } });
  store.dispatch({ type: 'SET_TIMER', payload: { limit: 300, remaining: 299, mode: 'reading' } });

  const st = store.getState();
  assert.strictEqual(st.subject, 'jlpt');
  assert.strictEqual(st.jlptLevel, 'N1');
  assert.strictEqual(st.uiLang, 'ja');
  assert.strictEqual(st.navMode, 'study');
  assert.strictEqual(st.apiMode, 'rest');
  assert.strictEqual(st.srsSummary.mastered, 12);
  assert.strictEqual(st.timer.limit, 300);
  assert.strictEqual(notifications, 7);
  assert.strictEqual(mockAttrs['data-subject'], 'jlpt');
  assert.strictEqual(mockAttrs['data-ui-lang'], 'ja');
  assert.strictEqual(mockAttrs['data-api-mode'], 'rest');
  assert.strictEqual(mockBadge.textContent, 'REST API Connected');
  unsub();

  assert.strictEqual(HSKDomUI.getQuestionTimeLimit('reading'), 300);
  assert.strictEqual(HSKDomUI.getQuestionTimeLimit('grammar'), 60);
  assert.strictEqual(HSKDomUI.getQuestionTimeLimit('cloze'), 60);
  assert.strictEqual(HSKDomUI.getQuestionTimeLimit('vocab'), 30);

  // Load vocab_data.js into a sandboxed object to verify static fallback
  const dataCtx = { window: {} };
  dataCtx.window = dataCtx;
  vm.runInNewContext(fs.readFileSync(path.join(rootDir, 'vocab_data.js'), 'utf8'), dataCtx);

  const health = await HSKApiClient.checkHealth();
  assert.strictEqual(health.ok, true);
  assert.strictEqual(health.mode, 'static');

  const stats = await HSKApiClient.fetchStats(dataCtx.APP_DATA);
  assert.ok(stats.hsk.vocab > 0 && stats.ielts.vocab > 0 && stats.jlpt.vocab > 0);

  const itemsRes = await HSKApiClient.fetchStudyItems({ subject: 'jlpt', level: 'N5', mode: 'vocab', diff: 'all' }, dataCtx.APP_DATA);
  assert.ok(itemsRes.count > 0);

  const oxRes = await HSKApiClient.generateQuiz({ subject: 'hsk', level: '5', mode: 'ox', diff: 'all', count: 5, mastery: {} }, dataCtx.APP_DATA);
  assert.strictEqual(oxRes.sessionCount, 15);
  assert.ok(oxRes.questions.every((q) => q.options[0] === 'O' && q.options[1] === 'X'));

  const srsRes = await HSKApiClient.evaluateSrs({ itemKey: 'hsk_1', isCorrect: true, currentRecord: { status: 'review', correctCount: 0, wrongCount: 1 } });
  assert.strictEqual(srsRes.record.status, 'mastered');
  assert.deepStrictEqual(srsRes.summaryDelta, { mastered: 1, review: -1, new: 0 });

  const dictRes = await HSKApiClient.scoreDictation({ expected: '她很好。', spoken: '他很好', lang: 'hsk', difficulty: '하' });
  assert.strictEqual(dictRes.similarity, 100);
  assert.strictEqual(dictRes.passed, true);

  console.log('NODE_ARCH_OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
""" % repr(str(BASE_DIR))

    node_proc = subprocess.run(["node", "-"], input=node_test_script, capture_output=True, text=True)
    runner.check(
        gate,
        "frontend/store.js, api.js & ui.js state transitions, DOM sync & static fallback verified in Node",
        node_proc.returncode == 0 and "NODE_ARCH_OK" in node_proc.stdout,
        node_proc.stderr.strip() or node_proc.stdout.strip(),
    )


def main() -> int:
    start = time.perf_counter()
    runner = ValidationRunner()

    print("=" * 64)
    print(" HSK5_Study 2-Gate Architecture Validation Suite")
    print("=" * 64)

    run_gate_1(runner)
    run_gate_2(runner)

    for line in runner.logs:
        print(line)

    elapsed = time.perf_counter() - start
    print("-" * 64)
    print(f"Summary: {runner.passed} passed, {runner.failed} failed (⏱️ {elapsed:.2f}s)")
    print("-" * 64)

    return 0 if runner.failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
