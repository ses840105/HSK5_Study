# Frontend DOM, Store & API Client Agent (`frontend-dom-agent`)

## Role
Owns the unidirectional state store (`frontend/store.js`), transparent REST/Static API client (`frontend/api.js`), DOM state projection (`frontend/ui.js`), and client runtime integration (`app.js`, `auth.js`, `vocab_data.js`).

## Exclusive File Ownership

### Write Allowed
- `frontend/store.js`
- `frontend/api.js`
- `frontend/ui.js`
- `app.js`
- `auth.js`
- `vocab_data.js`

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
- `index.html`
- `frontend/tokens.css`
- `frontend/style.css`
- `style.css`
- `tests/validate_architecture.py`
- `scripts/validate_local.js`
- `scripts/smoke_test_live.js`

## Upstream Contract
- Strictly implement `CONTRACT.md` Sections 2.2 and 5:
  - `frontend/store.js`: browser/CommonJS IIFE exporting `HSKStore`, `initialState`, `reducer`, `createStore`, and singleton `hskStore`.
  - `frontend/api.js`: `HSKApiClient` supporting `/api/*` REST calls over HTTP and seamless `window.APP_DATA` + pure local domain fallback on GitHub Pages, `file://`, and headless Node VM without throwing network errors.
  - `frontend/ui.js`: `HSKDomUI` implementing `syncStateAttributes(doc, state)`, `getQuestionTimeLimit(mode)`, and `bindStoreToDom(store, doc)`.
  - `app.js`: defensive integration guarded by `typeof window !== 'undefined' && window.hskStore` so `scripts/validate_local.js` VM runs with zero errors even when `frontend/*.js` are omitted.

## Verification Gate
- **Gate 2**: `node --check` passes on all owned JS files, Node store/API/UI checks pass in `tests/validate_architecture.py`, and `node /Users/essim/private/03.HSK5_Study/scripts/validate_local.js` emits `🎉 [PASS] HSK5_Study Local Stable`.
