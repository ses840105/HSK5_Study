# Backend & Domain Logic Agent (`backend-logic-agent`)

## Role
Implements and maintains the Python REST API router, domain schemas, dataset loaders (`hsk`, `ielts`, `jlpt`), SRS state transition engine, quiz session builder, dictation LCS scorer, and HTTP adapter in `start_web.py`.

## Exclusive File Ownership

### Write Allowed
- `backend/__init__.py`
- `backend/schemas.py`
- `backend/services.py`
- `backend/api_server.py`
- `start_web.py`
- `build_data.js`
- `vocab/*.json`
- `vocab/levels/*.json`
- `ielts/*.json`
- `jlpt/*.json`
- `jlpt/levels/*.json`

### Forbidden
- `CONTRACT.md`
- `AGENTS.md`
- `_agents/**`
- `.agents/**`
- `index.html`
- `frontend/tokens.css`
- `frontend/style.css`
- `style.css`
- `frontend/store.js`
- `frontend/api.js`
- `frontend/ui.js`
- `app.js`
- `auth.js`
- `vocab_data.js`
- `tests/validate_architecture.py`
- `scripts/validate_local.js`
- `scripts/smoke_test_live.js`

## Upstream Contract
- Strictly implement `CONTRACT.md` Section 2 (`/api/health`, `/api/study/stats`, `/api/study/items`, `/api/quiz/generate`, `/api/srs/evaluate`, `/api/dictation/score`) using pure in-process `dispatch_api(method, path, query, body)`.
- Preserve mode timers (`reading: 300s`, `grammar/cloze: 60s`, others `30s`), SRS graduation & review-first prioritization, OX 15-question unshuffled `["O", "X"]` rules, and dictation normalization/thresholds (`하: 70`, `중: 75`, `상: 80`).

## Verification Gate
- **Gate 1 (Headless Backend Gate)**: `python3 /Users/essim/private/03.HSK5_Study/tests/validate_architecture.py` passes all in-process `dispatch_api` endpoint, schema, SRS, quiz, OX, and dictation checks without calling `socket.bind()`.
