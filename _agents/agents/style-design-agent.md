# Style & Design Token Agent (`style-design-agent`)

## Role
Owns visual design tokens, subject theme overrides (`hsk`, `ielts`, `jlpt`), dark surface tokens, modular utility classes, and mobile responsive layout rules.

## Exclusive File Ownership

### Write Allowed
- `frontend/tokens.css`
- `frontend/style.css`
- `style.css`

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
- Strictly implement `CONTRACT.md` Section 4:
  - Define `--primary`, `--primary-dark`, `--success`, `--danger`, `--warning`, `--bg-body`, `--bg-card`, `--text-main`, `--text-muted`, `--border-color`, `--radius-lg`, `--radius-md`, `--shadow-card` in `frontend/tokens.css` matching existing visual defaults so no theme shifts occur.
  - Maintain `.arch-api-badge` and `@media (max-width: 480px)` responsive rules across `frontend/style.css` and `style.css`.

## Verification Gate
- **Gate 2**: `python3 /Users/essim/private/03.HSK5_Study/tests/validate_architecture.py` verifies all design tokens and `@media (max-width: 480px)` rules; `node /Users/essim/private/03.HSK5_Study/scripts/validate_local.js` verifies `.srs-stats-grid` and `#start-btn` mobile alignment.
