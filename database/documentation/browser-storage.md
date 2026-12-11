# Browser storage map

Exact keys/names from source. Changing any identifier orphans existing browser state
(sessions, recovery checkpoints, pending submissions) — treat them as compatibility contracts.

## Faculty SPA — localStorage

| Key | Source | Contents |
| :--- | :--- | :--- |
| `talent_iq_static_exams_v1` | `frontend/src/services/storage/staticStore.ts:35` | All exams (SPA working copy) |
| `talent_iq_static_submissions_v1` | `staticStore.ts:36` | All submissions |
| `talent_iq_static_shared_papers_v1` | `staticStore.ts:37` | Shareable public-paper cache |
| `talent_iq_dept_sheets_v1` | `frontend/src/services/integrations/googleSheetsService.ts:78` | Department → spreadsheet/deployment/script registry |
| `talentiq_appearance_v1` | `frontend/src/app/providers/AppearanceProvider.tsx:21` | Light/dark + wave appearance settings |
| `talentiq_admin_session_v1` | `frontend/src/features/authentication/services/authSession.ts:25` | `{user, expiresAt}` faculty session, 30-min TTL (`SESSION_TTL_MS`, line 24) |

The SPA does **not** use IndexedDB or `sessionStorage` (no matches in `frontend/src` outside the
generated-HTML engine strings).

## Authentication session storage (multi-store)

All in `frontend/src/features/authentication/services/authSession.ts`:

| Mechanism | Identifier | Notes |
| :--- | :--- | :--- |
| In-memory | `memoryUser` / `memoryExpiresAt` | First read tier |
| localStorage | `talentiq_admin_session_v1` | 30-minute TTL, validated on read, removed when expired |
| Cache Storage | cache `talentiq-session-cache-v1`, key `/__talentiq_admin_session__` (lines 26–27) | Mirrors the localStorage payload |
| BroadcastChannel | `talentiq_tab_handoff_v1` (line 29) | Cross-tab session handoff (`storage` event on the localStorage key also observed) |
| URL fragment | `#tiq_auth=` (`TAB_HANDOFF_HASH_KEY`, line 28) | Base64url `{user, exp}` handoff for new-tab launches; `exp` accepted within TTL + 60 s grace |

## Service worker cache

| Identifier | Source | Notes |
| :--- | :--- | :--- |
| `talent-iq-static-v2` | `public/sw.js:1` (`CACHE_NAME`) | Network-first app-shell caching; the SPA entry (`frontend/src/app/main.tsx`) clears stale caches outside development |

## Student runner — offline exam HTML (embedded in generated file)

Template: `exam-runner/templates/offlineExamTemplate.ts` (runner script in `OFFLINE_TEMPLATE_AFTER_POOL` + string pool).

| Store | Identifier | Contents |
| :--- | :--- | :--- |
| IndexedDB | database `TalentIQExamDB`; stores `sessions`, `pendingSubmissions` | In-progress session checkpoints and completed-but-unsynced submissions (crash/power-loss recovery, resume only inside the valid schedule window) |
| localStorage | fallback mirror of the same records (dual persistence) | Same checkpoint/pending records when IndexedDB is unavailable; fresher snapshot wins on reopen |
| sessionStorage | post-submit seal marker | Shared-PC protection: after a confirmed submit the master string is sealed in the tab DOM (`SEALED_CORRUPTED:`) so the same tab copy cannot resubmit |

## Student runner — live quiz HTML (embedded in generated file)

Engine: `frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts`.

| Store | Identifier | Source |
| :--- | :--- | :--- |
| IndexedDB | database `tiq_live_quiz_db_v1` (version 1); stores `sessions`, `pendingFinals`, both `keyPath: "examKey"` | lines 1721–1732 |
| Exam key | `TIQ_LQ_<targetBucket>_<hash36>` | `computeQuizKey`, line 1713 |
| localStorage fallback | `tiq_lq_<store>_<key>` (generic dual-persistence layer) | lines 1740–1774 |
| localStorage session | `tiq_lq_last_session_<quizKey>` | line 2262 |
| localStorage per-student | `tiq_lq_last_stu_<quizKey>_<STUDENTID-UPPERCASE>` | lines 2264, 3190 |

## Apps Script runtime storage (for reference)

| Service | Identifier | Purpose |
| :--- | :--- | :--- |
| `PropertiesService` | `SUB_<submissionId>` → `DUP` / `SAVED` | Duplicate blocking + `status` confirmation (`apps-script/Code.gs`) |
| `CacheService` | `TIQ_LBM_<sanitizedTab>` (4 s TTL) | Logbook-metric recompute throttle (`apps-script/Processor.gs`) |
| `CacheService` | `TIQ_RANK_<sanitizedTab>` (3 s TTL) | Rank-recompute throttle (`apps-script/Code.gs`) |
| `LockService` | script lock, `waitLock(25000)` POST / `waitLock(15000)` `createSheet`/`renameSheet` | Serializes concurrent sheet writes (`apps-script/Code.gs`) |
