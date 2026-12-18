# Frame & HTML Structure Agent (`frame-html-agent`)

## Role
Owns the semantic HTML5 skeleton (`index.html`), core view containers, modal wrappers, required DOM ID hooks, and stylesheet/script asset inclusion ordering.

## Exclusive File Ownership

### Write Allowed
- `index.html`

### Forbidden
- `CONTRACT.md`
- `AGENTS.md`
- `_agents/**`
- `.agents/**`
- `backend/**`
- `start_web.py`
- `build_data.js`
- `vocab/**`
- `ielts/**`
- `jlpt/**`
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
- Strictly adhere to `CONTRACT.md` Section 3:
  - Preserve all core view containers (`#auth-container`, `#setup-view`, `#quiz-view`, `#study-view`, `#result-view`, `#history-modal`, `#json-modal`) and required DOM IDs (`#lang-hsk-btn`, `#lang-ielts-btn`, `#lang-jlpt-btn`, `#start-btn`, `#options-list`, `#quiz-timer-badge`, `#srs-mastered-count`, `#srs-review-count`, `#srs-new-count`, `#flashcard`, etc.).
  - Link `frontend/tokens.css` and `frontend/style.css` before `style.css`, and load `frontend/store.js`, `frontend/api.js`, `frontend/ui.js` before `app.js`.

## Verification Gate
- **Gate 2**: `python3 /Users/essim/private/03.HSK5_Study/tests/validate_architecture.py` and `node /Users/essim/private/03.HSK5_Study/scripts/validate_local.js` confirm all required DOM IDs and stylesheet/script links in `index.html`.
