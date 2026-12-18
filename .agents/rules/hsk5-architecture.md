---
trigger: always_on
description: "HSK5_Study Contract-First 6-Subagent Exclusive Ownership & 2-Gate Validation Architecture"
---

# HSK5_Study Contract-First Architecture & 5-Step Pipeline Rule

In this project (`/Users/essim/private/03.HSK5_Study`), all development, feature enhancement, bug fixes, or refactoring must strictly adhere to **`CONTRACT.md`**, the **Contract-First + Physically Decoupled Full-Stack (`REST API Backend/Logic` + `Frame/HTML` + `Style/CSS` + `Frontend UI/DOM/Store`) + 6-Subagent Exclusive Ownership + 2-Gate Validation** architecture, and the **5-Step Development Pipeline**:

```
[Step 1: 기획&브랜치] ──> [Step 2: 6-에이전트 구현] ──> [Step 3: 2-Gate 로컬 검증 (QA)] ──> [Step 4: Git Push & 배포] ──> [Step 5: 라이브 최종 점검]
```

### 1. Contract-First 6-Subagent Exclusive Ownership (`_agents/agents/*.md`)
Every mutable path belongs to **exactly one** subagent with zero write overlap (defined in `CONTRACT.md` Section 1):
1. **`lead-architect`** (`_agents/agents/lead-architect.md`): `CONTRACT.md`, `AGENTS.md`, `_agents/rules/hsk5-architecture.md`, `.agents/rules/hsk5-architecture.md`, `_agents/agents/*.md`.
2. **`backend-logic-agent`** (`_agents/agents/backend-logic-agent.md`): `backend/__init__.py`, `backend/schemas.py`, `backend/services.py`, `backend/api_server.py`, `start_web.py`, `build_data.js`, `vocab/*.json`, `vocab/levels/*.json`, `ielts/*.json`, `jlpt/*.json`, `jlpt/levels/*.json`.
3. **`frame-html-agent`** (`_agents/agents/frame-html-agent.md`): `index.html`.
4. **`style-design-agent`** (`_agents/agents/style-design-agent.md`): `frontend/tokens.css`, `frontend/style.css`, `style.css`.
5. **`frontend-dom-agent`** (`_agents/agents/frontend-dom-agent.md`): `frontend/store.js`, `frontend/api.js`, `frontend/ui.js`, `app.js`, `auth.js`, `vocab_data.js`.
6. **`validation-qa-agent`** (`_agents/agents/validation-qa-agent.md`): `tests/validate_architecture.py`, `scripts/validate_local.js`, `scripts/smoke_test_live.js`.

*(Legacy hierarchical team aliases `hsk5-team-manager`, `hsk5-ui-ux-architect`, `hsk5-quiz-engine`, `hsk5-multimedia-audio`, and `hsk5-qa-validator` remain mapped under this unified contract.)*

### 2. Physical Decoupling & Unidirectional State (`UI = f(State)`)
- **REST API + Static Fallback**: `backend/api_server.py` exposes pure in-process `dispatch_api(method, path, query, body)` wired into `start_web.py`. `frontend/api.js` transparently resolves via `/api/*` over HTTP or `window.APP_DATA` + pure local domain evaluation on GitHub Pages, `file://`, and headless Node VM.
- **Frame & Style Separation**: `index.html` links `frontend/tokens.css` and `frontend/style.css` before `style.css`, preserving all required DOM IDs and `@media (max-width: 480px)` rules.
- **Store & DOM Projection**: `frontend/store.js` (`HSKStore` / `hskStore`) and `frontend/ui.js` (`HSKDomUI.bindStoreToDom`) project `body[data-subject]`, `body[data-ui-lang]`, and `body[data-api-mode]`.

### 3. Mandatory 2-Gate Validation Signals & Operational Rules
- **Gate 1 + Gate 2 Architecture Gatekeeper**:
  - Run `python3 /Users/essim/private/03.HSK5_Study/tests/validate_architecture.py` (strictly headless, zero `socket.bind()`).
- **Step 3 Local VM Gatekeeper Requirement**:
  - No code or data may be committed or merged into `main` without running `node /Users/essim/private/03.HSK5_Study/scripts/validate_local.js` and obtaining:
    ```
    🎉 [PASS] HSK5_Study Local Stable
    ```
- **Step 4 & Step 5 Deployment**:
  - Use Semantic Commit messages (`feat:`, `fix:`, `docs:`, `style:`), merge to `main`, and verify live deployment via `node scripts/smoke_test_live.js`:
    ```
    🎉 [PASS] HSK5_Study Live Production Smoke Test Complete — Task Closed
    ```
- **Audio Rule**:
  - Never execute standalone audio alerts (`afplay Glass.aiff` / `Sosumi.aiff`) inside subagents; only the top-level coordinator plays the final notification upon full completion.
- **Unrestricted Read Authority & Zero Questions**:
  - 모든 에이전트는 프로젝트 및 시스템 내 모든 파일/디렉토리에 대해 **100% Read 권한**을 보유하며, 파일 읽기 시 사용자에게 권한이나 확인을 묻지 않고 즉시 실행합니다.
- **Execution Time Reporting**:
  - 모든 명령어 및 작업 수행 시 소요 시간(`⏱️ 수행 시간: X.XXs`)을 항상 함께 명시하여 출력합니다.
