# HSK5_Study Architecture Contract (`CONTRACT.md`)

> **Single Source of Truth** for the **Contract-First + Physically Decoupled Full-Stack (`REST API Backend/Logic` + `Frame/HTML` + `Style/CSS` + `Frontend UI/DOM/Store`) + 6-Subagent Exclusive Ownership + 2-Gate Validation** architecture of **HSK5_Study** (`/Users/essim/private/03.HSK5_Study`).

---

## 1. Architecture Overview & Exclusive Subagent File Ownership Matrix

HSK5_Study separates concerns across four physically decoupled runtime layers plus contract governance and automated 2-gate verification:

```text
+-----------------------------------------------------------------------------+
|                        CONTRACT.md (Single Source of Truth)                 |
+---------+---------------------+----------------------+----------------------+
          |                     |                      |
          v                     v                      v
+-------------------+  +------------------+   +-------------------------------+
| Backend / Logic   |  | Frame + Style    |   | Frontend Store / API / DOM UI |
| backend/*.py      |  | index.html       |   | frontend/store.js             |
| start_web.py      |  | frontend/        |   | frontend/api.js               |
| vocab|ielts|jlpt  |  |  tokens.css      |   | frontend/ui.js                |
|                   |  |  style.css       |   | app.js (UI = f(State) bridge) |
+---------+---------+  +--------+---------+   +---------------+---------------+
          |                     |                             |
          +---------------------+-----------------------------+
                                |
                                v
                 +------------------------------+
                 | 2-Gate Validation Suite      |
                 | Gate 1: Backend/Logic        |
                 | Gate 2: Frame/Style/DOM/QA   |
                 +------------------------------+
```

### Exclusive File Ownership Matrix (Zero Overlapping Write Paths)

Every mutable file in the repository belongs to **exactly one** subagent. Cross-boundary edits must be coordinated through `CONTRACT.md` updates by `lead-architect` first.

| Subagent | Role | Write Allowed (Exclusive Scope) | Forbidden (Read-Only) |
| :--- | :--- | :--- | :--- |
| **`lead-architect`** | Contract governance, task decomposition, architecture rules | `CONTRACT.md`, `AGENTS.md`, `_agents/rules/hsk5-architecture.md`, `.agents/rules/hsk5-architecture.md`, `_agents/agents/*.md` | `backend/**`, `start_web.py`, `index.html`, `style.css`, `frontend/**`, `app.js`, `auth.js`, `vocab_data.js`, `build_data.js`, `tests/**`, `scripts/**`, `vocab/**`, `ielts/**`, `jlpt/**` |
| **`backend-logic-agent`** | REST router, domain schemas, SRS/quiz/dictation services, dataset bundles | `backend/__init__.py`, `backend/schemas.py`, `backend/services.py`, `backend/api_server.py`, `start_web.py`, `build_data.js`, `vocab/*.json`, `vocab/levels/*.json`, `ielts/*.json`, `jlpt/*.json`, `jlpt/levels/*.json` | `CONTRACT.md`, `AGENTS.md`, `_agents/**`, `.agents/**`, `index.html`, `style.css`, `frontend/**`, `app.js`, `auth.js`, `vocab_data.js`, `tests/**`, `scripts/**` |
| **`frame-html-agent`** | Semantic HTML frame, core view containers, DOM ID preservation, script/style wiring | `index.html` | `CONTRACT.md`, `AGENTS.md`, `_agents/**`, `.agents/**`, `backend/**`, `start_web.py`, `style.css`, `frontend/**`, `app.js`, `auth.js`, `vocab_data.js`, `build_data.js`, `tests/**`, `scripts/**`, `vocab/**`, `ielts/**`, `jlpt/**` |
| **`style-design-agent`** | CSS design tokens, theme accents, modular utilities, responsive `@media (max-width: 480px)` rules | `frontend/tokens.css`, `frontend/style.css`, `style.css` | `CONTRACT.md`, `AGENTS.md`, `_agents/**`, `.agents/**`, `backend/**`, `start_web.py`, `index.html`, `frontend/*.js`, `app.js`, `auth.js`, `vocab_data.js`, `build_data.js`, `tests/**`, `scripts/**`, `vocab/**`, `ielts/**`, `jlpt/**` |
| **`frontend-dom-agent`** | Unidirectional state store, REST/Static API client, DOM projection, client interaction wiring | `frontend/store.js`, `frontend/api.js`, `frontend/ui.js`, `app.js`, `auth.js`, `vocab_data.js` | `CONTRACT.md`, `AGENTS.md`, `_agents/**`, `.agents/**`, `backend/**`, `start_web.py`, `index.html`, `frontend/*.css`, `style.css`, `build_data.js`, `tests/**`, `scripts/**`, `vocab/**`, `ielts/**`, `jlpt/**` |
| **`validation-qa-agent`** | Headless Gate 1/Gate 2 validation, VM runtime smoke & regression suites | `tests/validate_architecture.py`, `scripts/validate_local.js`, `scripts/smoke_test_live.js` | `CONTRACT.md`, `AGENTS.md`, `_agents/**`, `.agents/**`, `backend/**`, `start_web.py`, `index.html`, `frontend/**`, `style.css`, `app.js`, `auth.js`, `vocab_data.js`, `build_data.js`, `vocab/**`, `ielts/**`, `jlpt/**` |

---

## 2. REST API Contract (`/api/*`) & Static Fallback Specification

All REST endpoints are implemented in-process by `backend.api_server.dispatch_api(method, path, query, body)` and exposed over HTTP by `start_web.py` (`CustomHTTPHandler.do_GET` and `CustomHTTPHandler.do_POST`). Every error returns structured JSON (`{"ok": false, "error": "<message>"}`) with HTTP status `400`, `404`, `405`, or `500`.

### 2.1 Endpoints

1. **`GET /api/health`**
   - **Response (`200`)**:
     ```json
     {
       "ok": true,
       "service": "hsk5-study-api",
       "version": "2.0.0",
       "subjects": ["hsk", "ielts", "jlpt"]
     }
     ```

2. **`GET /api/study/stats`**
   - **Response (`200`)**: Dataset counts across `hsk`, `ielts`, and `jlpt`, including level breakdowns (`hskLevels`, `jlptLevels`) and top-level legacy keys (`hsk.vocab`, `hsk.chengyu`, `hsk.grammar`, `ielts.vocab`, `ielts.idioms`, `ielts.grammar`, `jlpt.*`) plus `totals` and `ok: true`.

3. **`GET /api/study/items?subject=hsk&level=5&mode=vocab&diff=all`**
   - **Query Parameters**:
     - `subject`: `"hsk"` | `"ielts"` | `"jlpt"` (default `"hsk"`)
     - `level`: `"1"`..`"6"`, `"7-9"` for `hsk` (default `"5"`); `"N5"`..`"N1"` or `"all"` for `jlpt` (default `"N2"`); `"ielts"` for `ielts`
     - `mode`: `"vocab"` | `"grammar"` | `"listening"` | `"chengyu"` | `"idioms"` | `"cloze"` | `"reading"` | `"dictation"` | `"ox"` | `"colloc"`
     - `diff`: `"all"` | `"하"` | `"중"` | `"상"`
   - **Response (`200`)**:
     ```json
     {
       "ok": true,
       "subject": "hsk",
       "level": "5",
       "mode": "vocab",
       "diff": "all",
       "count": 103,
       "items": [ ... ]
     }
     ```

4. **`POST /api/quiz/generate`**
   - **Request Body**:
     ```json
     {
       "subject": "hsk",
       "level": "5",
       "mode": "vocab",
       "diff": "중",
       "count": 5,
       "mastery": { "hsk_1": { "status": "review", "correctCount": 0, "wrongCount": 1 } }
     }
     ```
   - **Rules**:
     - Difficulty filter prioritizes matching `diff` (Tier 1), then adjacent difficulties (Tier 2/3) if pool is short.
     - SRS graduation filter excludes `status == "mastered"` items unless the non-mastered pool is exhausted.
     - Prioritizes `status == "review"` items first with `isReview: true`.
     - When `mode == "ox"`, enforces `sessionCount = 15` (if available) and unshuffled `options: ["O", "X"]`.
     - `timerRule` uses `get_question_time_limit(mode)`: `300` for `reading`, `60` for `grammar` and `cloze`, `30` for `vocab`, `listening`, `chengyu`, `idioms`, `dictation`, `ox`, `mixed`.
   - **Response (`200`)**:
     ```json
     {
       "ok": true,
       "sessionCount": 5,
       "timerRule": {
         "mode": "vocab",
         "seconds": 30,
         "unit": "seconds",
         "byDifficulty": { "하": 30, "중": 60, "상": 300 }
       },
       "questions": [ ... ]
     }
     ```

5. **`POST /api/srs/evaluate`**
   - **Request Body**:
     ```json
     {
       "itemKey": "hsk_1",
       "isCorrect": true,
       "currentRecord": { "correctCount": 0, "wrongCount": 1, "status": "review" }
     }
     ```
   - **Rules**:
     - `isCorrect == true` -> `status = "mastered"`, `correctCount += 1`.
     - `isCorrect == false` -> `status = "review"`, `wrongCount += 1`.
   - **Response (`200`)**:
     ```json
     {
       "ok": true,
       "itemKey": "hsk_1",
       "record": { "correctCount": 1, "wrongCount": 1, "status": "mastered", "lastUpdated": 1700000000000 },
       "summaryDelta": { "mastered": 1, "review": -1, "new": 0 }
     }
     ```

6. **`POST /api/dictation/score`**
   - **Request Body**:
     ```json
     {
       "expected": "她很好。",
       "spoken": "他很好",
       "lang": "hsk",
       "difficulty": "하"
     }
     ```
   - **Rules**:
     - Normalizes punctuation, Chinese homophones (`她/它 -> 他`, `地/得 -> 的`, `作 -> 做`), digits, and English contractions (`don't -> do not`, `can't -> cannot`, etc.) + UK/US spelling variants.
     - Computes LCS similarity (`0.0`..`100.0`) against thresholds: `"하": 70.0`, `"중": 75.0`, `"상": 80.0`.
   - **Response (`200`)**:
     ```json
     {
       "ok": true,
       "similarity": 100.0,
       "threshold": 70.0,
       "passed": true,
       "normalizedExpected": "他很好",
       "normalizedSpoken": "他很好"
     }
     ```

### 2.2 Static Fallback Specification (`frontend/api.js`)
When hosted on GitHub Pages (`https://ses840105.github.io/HSK5_Study/`), opened directly via `file://`, or executed inside a headless Node VM (`scripts/validate_local.js`):
1. `frontend/api.js` probes `GET /api/health` only when `fetch` exists and `window.location.protocol` is `http:` or `https:`.
2. If the probe fails, returns non-JSON (e.g. GitHub Pages 404), or runs in `file://` / Node VM, `HSKApiClient` sets `apiMode = "static"` and never throws unhandled network errors.
3. All 6 operations (`checkHealth`, `fetchStats`, `fetchStudyItems`, `generateQuiz`, `evaluateSrs`, `scoreDictation`) transparently resolve using `window.APP_DATA` and deterministic client-side domain logic mirroring `backend/services.py`.

---

## 3. Semantic Frame DOM Contract (`index.html`)

The semantic frame in `index.html` guarantees backward-compatible DOM hooks for `app.js`, `auth.js`, `frontend/ui.js`, and automated QA checks.

### 3.1 Core View Containers & Modals
- `#auth-container`: Login / Sign-up authentication wrapper
- `#setup-view`: Quiz configuration, SRS summary, mode grid, count & difficulty selectors
- `#quiz-view`: Active quiz viewport (status bar, timer, audio/dictation/reading/OX/options, explanations)
- `#study-view`: Flashcard study viewport
- `#result-view`: End-of-session score & grade summary
- `#history-modal`: Study history & statistics modal
- `#json-modal`: Hot-load custom question/explanation JSON modal

### 3.2 Required Control & Display DOM IDs
- Subject & Level Switchers: `#lang-hsk-btn`, `#lang-ielts-btn`, `#lang-jlpt-btn`, `#hsk-level-bar`, `#jlpt-level-bar`, `#ui-lang-switcher`
- Navigation & Actions: `#main-mode-nav`, `#nav-mode-study`, `#nav-mode-quiz`, `#start-btn`, `#reset-progress-btn`, `#open-json-btn`, `#reload-json-btn`, `#apply-json-btn`
- Quiz & Timer Widgets: `#mode-grid`, `#options-list`, `#quiz-timer-badge` (semantic role `#question-timer-badge`), `#timer-display`, `#timer-bar-fill`, `#timer-hint-box`, `#diff-timer-easy`, `#diff-timer-mid`, `#diff-timer-hard`, `#dictation-box`, `#listening-player-box`, `#reading-box`
- SRS Summary Counters: `#srs-mastered-count`, `#srs-review-count`, `#srs-new-count`
- Study Flashcard Elements: `#study-cat-vocab`, `#study-cat-grammar`, `#study-cat-listening`, `#study-cat-chengyu`, `#flashcard-scene`, `#flashcard`, `#card-primary-text`, `#card-secondary-text`, `#card-meaning-ko`, `#card-meaning-en`, `#card-meaning-zh`, `#study-prev-btn`, `#study-flip-btn`, `#study-next-btn`, `#bridge-start-quiz-btn`
- Audio Controls: `#auto-tts-toggle`, `#tts-speed`, `#opt-speed-slow`, `#opt-speed-normal`, `#opt-speed-fast`, `#opt-speed-vfast`, `#tts-voice-select`

---

## 4. Style & Design Token Contract (`frontend/tokens.css`, `frontend/style.css`, `style.css`)

### 4.1 Required CSS Custom Properties (`:root`)
Defined in `frontend/tokens.css` (and preserved across `body.theme-ielts`, `body.theme-jlpt`, and `[data-theme="dark"]`):
- Brand & Semantic Colors: `--primary` (`#c92a2a`), `--primary-dark` (`#a61e1e`), `--primary-hover` (`#a61e1e`), `--primary-light` (`#ffe3e3`), `--success` (`#2b8a3e`), `--danger` (`#e03131`), `--warning` (`#f08c00`)
- Surfaces & Typography: `--bg-body`, `--bg-card` (`#ffffff`), `--text-main` (`#212529`), `--text-muted` (`#868e96`), `--border-color` (`#e9ecef`)
- Geometry & Elevation: `--radius-lg` (`16px`), `--radius-md` (`12px`), `--radius-sm` (`8px`), `--shadow-card`, `--card-shadow`

### 4.2 Responsive Breakpoint Contract (`@media (max-width: 480px)`)
Both `frontend/style.css` and `style.css` enforce mobile-first defensive alignment at `@media (max-width: 480px)`:
- `.srs-stats-grid` preserves 3 non-clipping columns with `minmax(0, 1fr)` and ellipsis labels.
- `#start-btn` expands to `width: 100%` centered below `.action-wrap`.
- `.arch-api-badge` and level/study toolbars wrap cleanly without horizontal overflow.

---

## 5. Unidirectional State (`UI = f(State)`) & 2-Gate Validation Contract

### 5.1 Unidirectional State Flow (`frontend/store.js` + `frontend/ui.js`)
```text
User / API Event ──> window.hskStore.dispatch(action) ──> Immutable Next State
                                                                │
   DOM Attributes (body[data-subject], body[data-ui-lang],      │
   body[data-api-mode], #arch-api-badge) <── HSKDomUI.bindStoreToDom(store, doc)
```
Supported reducer actions:
- `SET_SUBJECT`, `SET_LEVEL`, `SET_UI_LANG`, `SET_NAV_MODE`, `SET_QUIZ_CONFIG`, `SET_API_MODE`, `SET_SRS_SUMMARY`, `SET_TIMER`, `RESET_STATE`.

### 5.2 2-Gate Validation Contract
No change may be released without passing both gates cleanly (`exit 0`, zero live port binding):
1. **Gate 1 — Backend & Business Logic Gate (`python3 tests/validate_architecture.py`)**:
   - Exercises `backend.api_server.dispatch_api` in-process across all 6 REST endpoints, dataset loaders (`hsk`, `ielts`, `jlpt`), mode timer rules (`30/60/300s`), SRS transitions & prioritization, OX 15-item unshuffled `["O", "X"]` rules, and dictation LCS normalization/thresholds.
2. **Gate 2 — Frame, Style, Frontend DOM & Ownership Gate (`python3 tests/validate_architecture.py` + `node scripts/validate_local.js`)**:
   - Verifies `CONTRACT.md`, all 6 `_agents/agents/*.md` files with strictly disjoint `Write Allowed` paths, synced rules (`_agents/rules/hsk5-architecture.md` & `.agents/rules/hsk5-architecture.md`), `index.html` asset wiring & DOM IDs, CSS tokens & `@media (max-width: 480px)`, `node --check` syntax checks, Node state/API/UI checks, and the full headless VM suite (`🎉 [PASS] HSK5_Study Local Stable`).
