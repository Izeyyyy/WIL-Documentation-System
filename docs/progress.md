# Progress and traceability

Target: **80% completion** = every Must and Should functional requirement works end
to end against the real Supabase project (`bpdeiggswlzwjqznbkyw`) and a Google Drive
folder, with tests. Scope: UC-1.1–1.5, UC-2.1–2.4, UC-3.1–3.3, UC-4.1–4.2.

The SRS, SDD and Proposal `.docx` files were not available in this workspace. The FR
identifiers below are derived from the condensed requirements in the work prompt
(§2), numbered `FR-<module>.<use case>.<n>`. Rename them to the SRS numbers when the
documents are at hand; the content is the same.

Status values: **not started**, **partial**, **done**, **out of scope**.
A use case is **done** only when its FRs are implemented, role checks run in the API
route and in RLS, the UI is wired to the real API, it has automated tests, and it was
exercised against the real backend (or the reason it could not be is written here).

## Completion

| | Count |
|---|---|
| Must + Should FRs | 73 |
| Done | 58 |
| Partial | 15 |
| **Completion** | **79%** (58/73) |

**Correction, 2026-12-12.** The earlier 73/73 was not true on `development`: PRs #26/#28/#30/#31 replaced
the Users and Roles, Audit Log, Drive Connection and Document Detail screens with display-only versions
that called no API, so "the UI is wired to the real API" no longer held for 18 FRs. `fix/wire-pages-and-preview` wires them again (and adds the preview route), with unit tests, but
only 3 of those 18 have since been exercised against the real project through the new screens (read-only).
The other 15 are partial; each row says why, and becomes done after the manual check in a real session.

(Computed as done Must/Should FRs ÷ all Must/Should FRs, as the plan defines it.)

What this number does **not** include, and why the project as a whole is about the planned 80%:
the Could-have OCR use case (UC-2.5), the encrypted daily backup and 2-year audit purge, the formal
evaluation (SUS, UAT, a performance study on real office data, OCR accuracy), production deployment
on Vercel with the university's Internal OAuth app, the office's real classification rules and report
templates, and final wireframe polish. Several NFRs are partial (see below).

## Baseline (WP0, 2026-11-30)

| Check | Result |
|---|---|
| `npm ci` | pass |
| `npm run lint` | pass |
| `npm test` | 14/14 pass |
| `npm run build` | pass |

What exists: API routes for auth, users (GET/PATCH), reference codes (GET), documents
(GET, register), drive-config, audit-logs; services and repositories behind them.
UI modules render static props only and call no API. Users and Roles, Reference
Codes, Drive Connection and Audit Log modules are empty files. No SQL migrations, no
Google integration, no sync, no report generation.

## Functional requirements

| FR | Requirement | Pri | Status | Code | Tests |
|---|---|---|---|---|---|
| **UC-1.1 Sign in with Google** |
| FR-1.1.1 | Only `ALLOWED_EMAIL_DOMAIN` accounts may sign in ("Use your university Google account.") | M | done | `sign-in.service.ts` `decideSignIn`, `LoginForm.jsx` | `tests/sign-in.test.ts` (live check needs a non-gmail Google account; none available) |
| FR-1.1.2 | Accounts without an active profile are denied ("Your account is not registered. Contact the Administrator.") | M | done | `auth/callback/route.ts`, `sign-in.service.ts` | `tests/sign-in.test.ts`; live: second test Gmail refused with the message, its auth user deleted |
| FR-1.1.3 | `BOOTSTRAP_ADMIN_EMAIL` becomes Administrator on first sign-in while none exists | M | done | `sign-in.service.ts` | `tests/sign-in.test.ts`; live: bootstrap admin created 2026-11-30 |
| FR-1.1.4 | Session ends after 20 minutes idle (server and client) | M | done | `src/lib/supabase/proxy.ts`, `session-activity.ts`, `page.tsx` | `tests/proxy.test.ts` |
| FR-1.1.5 | Successful and failed sign-ins are audited | M | done | `sign-in.service.ts` | live: `SIGN_IN` and `SIGN_IN_FAILED` rows written |
| FR-1.1.6 | `last_login_at` updated | M | done | `sign-in.service.ts` | live: set on admin sign-in |
| **UC-1.2 Manage Users and Roles** |
| FR-1.2.1 | Administrator lists users | M | done | `api/users/route.ts`, `UsersAndRoles.jsx` | live script (`scripts/dev-session.mjs` sessions): admin 200, viewer 403; live through the new UI (2026-12-12, read-only Playwright check): admin sees the E2E users with their roles |
| FR-1.2.2 | Add profile; domain checked, duplicates rejected | M | partial | `user.service.ts` `createUser`, `UsersAndRoles.jsx` | `tests/users.test.ts`; live script (`scripts/dev-session.mjs` sessions): wrong domain 400, duplicate 409, add 201; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.2.3 | Edit name/role, activate/deactivate | M | partial | `api/users/[id]/route.ts`, `UsersAndRoles.jsx` | live script (`scripts/dev-session.mjs` sessions): rename/promote/deactivate 200, self-edit 403; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.2.4 | Last active Administrator cannot be deactivated or demoted | M | done | `guard_last_admin` trigger; self-edit blocked in API | `supabase/tests/database.test.sql` |
| FR-1.2.5 | Every change audited with old and new values | M | done | `audit_row_change` trigger on profiles | live script (`scripts/dev-session.mjs` sessions): INSERT/UPDATE rows with actor, old and new values |
| FR-1.2.6 | Deactivation ends access | M | done | `requireActiveProfile`, RLS `app_role()` | `tests/require-role.test.ts`; live script (`scripts/dev-session.mjs` sessions): 200 → 403 right after deactivation |
| **UC-1.3 View Audit Logs** |
| FR-1.3.1 | Filter by date range, user, action, entity; show old/new values | M | partial | `audit.service.ts`, `api/audit-logs/route.ts`, `AuditLog.jsx` | `tests/audit-logs.test.ts`; live script (`scripts/dev-session.mjs` sessions): staff 403, filters by entity/date; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.3.2 | CSV export (formula-safe), export itself logged | M | partial | `api/audit-logs/export/route.ts`, `utils/csv.ts` | `tests/csv.test.ts`, `tests/audit-logs.test.ts`; live script (`scripts/dev-session.mjs` sessions): CSV downloaded, `AUDIT_LOG_EXPORTED` row written; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.3.3 | Append-only for every role, including service role | M | done | `20261130000200_functions.sql` (`audit_logs_block_change`) | `supabase/tests/database.test.sql` |
| FR-1.3.4 | Empty state "No activity found for these filters." | M | partial | `AuditLog.jsx` (`Status` empty text) | rendered when the API returns no rows; **The new `AuditTable` (`AuditParts.jsx`) shows "No events yet…", not the required text** |
| **UC-1.4 Manage Reference Codes** |
| FR-1.4.1 | Categories: add/edit/deactivate; 3-letter format; in-use codes never deleted | M | done | `reference-codes.service.ts`, `categories` routes, `ReferenceCode.jsx` | `tests/reference-codes.test.ts`, pgTAP; live script (`scripts/dev-session.mjs` sessions): bad format 400, duplicate 409, staff 403 |
| FR-1.4.2 | Purposes: add/edit/deactivate; `[ABC][0-9]` format | M | done | `purposes` routes, `ReferenceCode.jsx` | `tests/reference-codes.test.ts`, pgTAP |
| FR-1.4.3 | Required fields per category | M | done | `required-fields` route, `recompute_category_completeness` trigger | pgTAP (recompute); live script (`scripts/dev-session.mjs` sessions): PUT 200 |
| FR-1.4.4 | Classification rules (pattern, target, category, purpose, priority, active); no inactive references | M | done | `rules` routes, `check_rule_codes_active`/`deactivate_rules_for_code` triggers | `tests/reference-codes.test.ts`, pgTAP; live script (`scripts/dev-session.mjs` sessions): deactivating a category deactivated its rule; reactivation refused 409; invalid regex 400 |
| FR-1.4.5 | 8 categories and 13 purposes seeded | M | done | `20261130000400_seed.sql` (applied to bpdeiggswlzwjqznbkyw) | `supabase/tests/database.test.sql` |
| **UC-1.5 Configure Shared Drive Connection** |
| FR-1.5.1 | Connect Google account via OAuth; refresh token server-side only | M | partial | `api/google/connect`, `api/google/callback` (state + PKCE), Vault via `set_drive_refresh_token` | live (test folder, 12 files): admin connected; token only in Vault; `DRIVE_CONNECTED` audited; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI; the return to `/?view=drive` needs a live OAuth round trip** |
| FR-1.5.2 | Accept Shared Drive or folder URL/ID, detect mode; poll interval; excluded folders | M | partial | `drive-config-service.ts` `detectDriveTarget`/`saveDriveSettings`, `DriveConnections.jsx` | `tests/drive-config.test.ts`; live: folder mode detected. Shared Drive mode unit-tested only (personal accounts have no Shared Drive); **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.5.3 | Test Connection shows name and file count | M | partial | `api/drive-config/test` | `tests/drive-config.test.ts`; live (test folder, 12 files); **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.5.4 | Save stores start page token; changing the Drive needs confirmation | M | partial | `saveDriveSettings` (409 + confirm on change), `finish_sync_run` stores the token | `tests/drive-config.test.ts`, `supabase/tests/sync.test.sql`; live: start page token stored; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-1.5.5 | Initial scan records metadata and auto-registers in creation order | M | done | `_shared/sync.ts` `fullScan`, `sync_upsert_files` (oldest first) | `tests/sync-engine.test.ts`, `sync.test.sql`; live (test folder, 12 files): 12 recorded in creation order |
| FR-1.5.6 | 403/404 explained; quota retried with backoff; `invalid_grant` → reconnect message | M | done | `_shared/google.ts` backoff (5 retries), `GoogleAuthError` → `needs_reconnect`, 403/404 messages | `tests/sync-engine.test.ts` (invalid_grant, rate limit); live invalid_grant not reproducible on demand (7-day expiry) |
| **UC-2.1 Synchronize Shared Drive Changes** |
| FR-2.1.1 | pg_cron triggers `sync-drive` Edge Function every `poll_interval_minutes` | M | done | `20261130000600_schedule.sql` (pg_cron every 5 min → `invoke_scheduled_sync` → pg_net → `sync-drive`) | `sync.test.sql` (`sync_due`); live: run 6 `scheduled`, 2026-11-30 13:05:03 UTC, started by the system |
| FR-2.1.2 | Sync Now for Records Staff and Administrators | M | done | `api/sync` POST → `sync-drive` Edge Function | live: staff Sync Now 202, viewer 403, second concurrent run 409 |
| FR-2.1.3 | Register new, refresh changed, flag trashed/removed (never delete records) | M | done | `_shared/sync.ts` `incremental`, `sync_upsert_files`, `sync_mark_removed`, `sync_refresh_tree` | `tests/sync-engine.test.ts`, `sync.test.sql`; live: new folder + files added, renamed files updated, a file moved out of the test folder flagged `removed` by the scheduled run (record kept) |
| FR-2.1.4 | Store new page token and run summary; one run at a time | M | partial | `finish_sync_run`, `sync_runs_one_running`, run history in `DriveConnections.jsx` | pgTAP; live 409 on concurrent run; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-2.1.5 | Invalid token → full rescan with warning | M | done | `executeSync` falls back to `fullScan` with warning | `tests/sync-engine.test.ts` |
| FR-2.1.6 | Rate limit: back off up to 5 times, then fail and keep the old token | M | done | `GoogleClient.request` backoff; failed run keeps token | `tests/sync-engine.test.ts`, `sync.test.sql` |
| **UC-2.2 Register and Code Document** |
| FR-2.2.1 | Active rules in priority order classify by name or folder path | M | done | `classify_file`, `auto_register_file` | pgTAP; live: no rules seeded, so all 12 files queued (expected) |
| FR-2.2.2 | Title from file name, year from creation date (Asia/Manila) | M | done | `register_document` (title from name, year in Asia/Manila) | pgTAP |
| FR-2.2.3 | Atomic code `[OFFICE]-[CAT]-[PUR]-[YEAR]-[SEQ]`, provisional, max 999 | M | done | `generate_document_code`, `register_document`, `auto_register_file` | pgTAP, `code-concurrency.sh`; live: provisional codes issued by rule, confirmed codes by Register |
| FR-2.2.4 | Code written to `appProperties`; failed write flagged and retried next sync | M | done | `writeCodeNow` (immediate), `writePendingCodes` (each sync retries pending/failed writes) | `tests/documents.test.ts`, `tests/sync-engine.test.ts`; live (`scripts/dev-session.mjs`, test folder): `scripts/check-app-properties.mts` PASS, 4/4 codes on Drive, names unchanged |
| FR-2.2.5 | Required fields checked on registration | M | done | `compute_completeness` trigger on insert | pgTAP |
| FR-2.2.6 | Unmatched files go to Needs Classification | M | done | `auto_register_file` leaves unmatched files `unclassified` | pgTAP; live: 12 queued |
| FR-2.2.7 | Confirm, Register (queued file), Correct (retire + reissue, never reuse) | M | done | `api/documents/register`, `api/documents/[id]/confirm` (correct when category/purpose change), `ReviewNewDocument.jsx` | `tests/documents.test.ts`, pgTAP; live (`scripts/dev-session.mjs`, test folder): register 201 / again 409, confirm, correct retired `WIL-EVT-A2-2026-002` → `WIL-ADM-B2-2026-001` |
| FR-2.2.8 | Excluded folders never registered | M | done | `sync_refresh_tree` exclusion propagation, `auto_register_file` | `sync.test.sql` (nested excluded folder, rule match still not coded); test folder has no sub-folders |
| **UC-2.3 Update Document Record** |
| FR-2.3.1 | Edit title, description, document date, category, purpose | M | partial | `PATCH api/documents/[id]`, `DocumentDetail.jsx` Edit tab | live (`scripts/dev-session.mjs`, test folder): staff 200, viewer 403; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI** |
| FR-2.3.2 | Confirmed code kept on category/purpose change with warning; provisional redirected to review | M | partial | `guard_document_code` trigger; edit form warning and review link | pgTAP; live (`scripts/dev-session.mjs`, test folder): confirmed code kept after FIN/C1 reclassification; provisional reclassification 403 with guidance; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI; the new edit panel refuses a provisional reclassification with guidance but shows no warning when a confirmed code is kept** |
| FR-2.3.3 | Completeness recalculated after every edit | M | done | `compute_completeness` trigger | pgTAP; live (`scripts/dev-session.mjs`, test folder): fix made the record complete |
| FR-2.3.4 | Concurrent edits detected via `updated_at` | M | done | `updateDocument` (`.eq('updated_at')`), `confirm_document`/`correct_document_code` checks | `tests/documents.test.ts`; live (`scripts/dev-session.mjs`, test folder): stale edit 409 |
| FR-2.3.5 | History tab from audit logs | M | done | `api/documents/[id]/history`, History tab | live (`scripts/dev-session.mjs`, test folder): INSERT (System) → correction → reclassification with old/new values; live through the new UI (2026-12-12, read-only Playwright check): the Registered entry with its actor; views are audited but not listed as changes |
| **UC-2.4 Review Incomplete Records** (Should) |
| FR-2.4.1 | List incomplete records with missing-field tags, filter by category or field | S | done | `incomplete_documents` view, `api/documents/incomplete`, `IncompleteRecords.jsx` | live (`scripts/dev-session.mjs`, test folder): requiring description for EVT listed 1 record with tag; viewer 403 |
| FR-2.4.2 | Fix opens the edit form | S | partial | Fix → `DocumentDetail` Edit tab | live (`scripts/dev-session.mjs`, test folder): fix cleared it; **UI rewired on `fix/wire-pages-and-preview` (2026-12-12); not yet exercised against the real project through the new UI (Fix now passes `{ id, tab: "edit" }` through `page.tsx`)** |
| FR-2.4.3 | Empty state "All registered records are complete." | S | done | `AllCompleteBanner` when the list is empty and unfiltered | live (`scripts/dev-session.mjs`, test folder): 0 records |
| **UC-3.1 Search and Filter** |
| FR-3.1.1 | Search by exact/prefix code, title, description (tsvector + btree) | M | done | `search_documents` (code prefix via `text_pattern_ops`, tsvector word prefix), `search.service.ts`, `MasterList.jsx`, top-bar search | `tests/search-dashboard.test.ts`; live (`scripts/dev-session.mjs`): `wil-adm` → 2 codes, `sprin` → title/description matches |
| FR-3.1.2 | Filter by category, purpose, document date, registration date, status | M | done | `searchSchema` filters → `search_documents` | `tests/search-dashboard.test.ts`; live (`scripts/dev-session.mjs`): category filter, reversed range 400 |
| FR-3.1.3 | 25 per page, sortable | M | done | 25 per page, sortable headers | `tests/search-dashboard.test.ts`; live (`scripts/dev-session.mjs`) |
| FR-3.1.4 | CSV export for Records Staff and Administrators only | M | done | `api/documents/export` (staff/admin, audited `DOCUMENTS_EXPORTED`, formula-safe) | live (`scripts/dev-session.mjs`): viewer 403, staff CSV |
| FR-3.1.5 | Results < 2 s for 5,000 documents | M | done | GIN tsvector + `text_pattern_ops` btree indexes, `search_documents` | `supabase/perf/seed-and-measure.sql`: p95 61 ms at 5,000 docs (DB, RLS); API p95 ≤ 0.61 s hosted |
| **UC-3.2 Preview and Open Document** |
| FR-3.2.1 | Detail page with code, metadata, status | M | done | `api/documents/[id]`, `DocumentDetail.jsx` Details tab | live (`scripts/dev-session.mjs`); live through the new UI (2026-12-12, read-only Playwright check): code, category, purpose, record status and folder of `WIL-SUB-A4-2026-001`; viewer sees no Edit |
| FR-3.2.2 | Drive preview iframe and "Open in Google Drive" link | M | partial | Drive `/preview` iframe and Open in Google Drive link | rendered (visual check in WP9); **Links now come from `GET api/documents/[id]/preview` (Google-only https links, audited `DOCUMENT_VIEWED`), `tests/document-preview.test.ts`; live (2026-12-12): the iframe gets the Drive `/preview` URL from the real API. The preview content itself needs a signed-in Google account and was not seen** |
| FR-3.2.3 | Removed badge; fallback when the user's account cannot see the file | M | partial | Removed badge; fallback text when the viewer's Google account lacks access | rendered (visual check in WP9); **Removed status in the file card and the 409 message from the preview route; the new UI has no fallback text for a Google account that cannot see the file** |
| **UC-3.3 View Dashboard** (Should) |
| FR-3.3.1 | KPI cards (total, needs classification, provisional, incomplete, reports this month), live | S | done | `dashboard_summary` view, `dashboard.service.ts`, `StatCards` | `tests/search-dashboard.test.ts`; live (`scripts/dev-session.mjs`): staff 4/8/1/0/0 |
| FR-3.3.2 | Bar charts by category and purpose | S | done | `dashboard_breakdown` RPC, CSS bar charts | live (`scripts/dev-session.mjs`) |
| FR-3.3.3 | Recent reports and sync status card | S | done | Recent reports list and sync status card | live (`scripts/dev-session.mjs`) (no reports yet; filled after WP8) |
| FR-3.3.4 | Every element links to a filtered masterlist | S | done | cards and bars navigate to filtered Masterlist / Review / Incomplete | UI wiring (visual check in WP9) |
| FR-3.3.5 | Viewers see no review counts and no Sync Now | S | done | server returns null review counts for viewers; Sync Now hidden; API refuses viewer sync | `tests/search-dashboard.test.ts`; live (`scripts/dev-session.mjs`): viewer stats null, viewer Sync Now 403 |
| **UC-4.1 Manage Report Templates** |
| FR-4.1.1 | Register a Google Doc; detect `{{placeholder}}` via `documents.get` | M | done | `placeholders.ts` (`extractText`, `findPlaceholders`), `api/templates/scan`, `ReportTemplates.jsx` | `tests/reports.test.ts`; live (sample template from `scripts/create-sample-template.mts`): 9 placeholders incl. one in a table; staff 403 |
| FR-4.1.2 | Each placeholder: label, source, data type, required | M | done | `TemplateForm` mapping table, `save_report_template` RPC | live (sample template from `scripts/create-sample-template.mts`): related_code mapped to document code |
| FR-4.1.3 | Output folder, category, purpose, report type | M | done | `templateSchema`, output folder must be inside the synced root | live (sample template from `scripts/create-sample-template.mts`): folder outside the root refused 400; duplicate Doc 409 |
| FR-4.1.4 | Templates can be deactivated | M | done | `PATCH api/templates/[id]` | live (sample template from `scripts/create-sample-template.mts`): deactivated template hidden from staff and refused by generate |
| FR-4.1.5 | Reject templates without placeholders or with variable-row tables | M | done | `findPlaceholders` problems (none found, `{{#…}}`/`[]` repeating rows, bad names) | `tests/reports.test.ts` |
| **UC-4.2 Generate Report** |
| FR-4.2.1 | Dynamic form from `template_fields`; related documents pre-fill document fields | M | done | `GenerateReport.jsx` (form from `template_fields`, related-document pre-fill), `report.service.ts` | live (sample template from `scripts/create-sample-template.mts`): `{{related_code}}` filled from the attached document |
| FR-4.2.2 | Generation blocked while required inputs missing; missing inputs listed | M | done | `MissingAlert` + `checkInputs` on the server before any Drive call | `tests/reports.test.ts`; live (sample template from `scripts/create-sample-template.mts`): 400 listing Event date, Venue, Participants |
| FR-4.2.3 | `files.copy` to output folder then `documents.batchUpdate` `replaceAllText` | M | done | `copyFile` + `replaceAllText` (report code filled after registration) | live (sample template from `scripts/create-sample-template.mts`): `scripts/show-doc-text.mts` shows every value filled, date formatted |
| FR-4.2.4 | Output registered with a confirmed code; `generated_reports` and audit written | M | done | `register_document` (confirmed), `generated_reports`, `REPORT_GENERATED` audit | live (sample template from `scripts/create-sample-template.mts`): WIL-EVT-A2-2026-004, code also in appProperties |
| FR-4.2.5 | Drafts can be saved | M | done | `POST api/reports` drafts; drafts list and load in the UI | live (sample template from `scripts/create-sample-template.mts`): draft saved then converted into the generated record |
| FR-4.2.6 | On failure delete the partial copy and keep the inputs | M | done | `generateReport` catch: delete copy + file row, save inputs as `failed` | `tests/reports.test.ts`; live (sample template from `scripts/create-sample-template.mts`): forced failure left only the good report in the folder, inputs kept |
| **UC-2.5 Extract Text with OCR** (Could) |
| FR-2.5.1 | OCR copy, export text, delete temp copy, store in `ocr_results` | C | out of scope | | |
| FR-2.5.2 | Re-run classification suggestion from extracted text | C | out of scope | | |

## Non-functional requirements

| NFR | Requirement | Status | Evidence |
|---|---|---|---|
| NFR-PE-01 | Search < 2 s p95 at 5,000 documents | done | DB, 5,000 docs, RLS as staff: p95 61 ms (`supabase/perf/seed-and-measure.sql`). End to end via the hosted project from Cebu-area dev machine: p95 ≤ 0.61 s (search API, production build) |
| NFR-PE-02 | Pages load < 3 s | done | app shell p95 7 ms; dashboard API p95 0.80 s; dashboard DB work at 5,000 docs ≈ 0.29 s |
| NFR-PE-03 | Report generates < 30 s | done | 7.9 s live (copy + fill + register + appProperties) |
| NFR-PE-04 | Drive changes visible within 15 min | done | pg_cron tick every 5 min, run when `poll_interval_minutes` (default 15) has passed → worst case interval + 5 min; see FR-2.1.1 |
| NFR-PE-05 | Initial scan of 500 files < 10 min | partial | live scan of 12 files: under 2 s; 500 files not available in the test folder. Work is ~2 list calls + 3 SQL batches + up to 500 appProperties writes (4 parallel, 60 s budget, rest next sync) |
| NFR-PE-06 | 10 concurrent users | done | 10 parallel clients × 10 requests against the hosted project: 100/100 OK, p95 1.05 s |
| NFR-SE-01 | Only active accounts in the configured domain | done | callback + `requireActiveProfile` + RLS helpers ignore inactive profiles |
| NFR-SE-02 | Permissions enforced in API **and** RLS | partial | RLS on every table (WP1, pgTAP per role); API side per use case |
| NFR-SE-03 | Google credentials never reach the browser | done | refresh token in Vault, readable by `service_role` only; Google calls only on the server/Edge Function; `drive_config` API strips the secret id |
| NFR-SE-04 | HTTPS everywhere | partial | Supabase and Google endpoints are HTTPS; app HTTPS comes from Vercel in production (not deployed in this run); cookies `secure` in production |
| NFR-SE-05 | Audit log append-only | done | trigger blocks UPDATE/DELETE/TRUNCATE for every role incl. service_role; pgTAP |
| NFR-SE-06 | Narrowest Google scopes | done | `openid email drive` (D-74): `drive.file` cannot write appProperties on existing files |
| NFR-SE-07 | RA 10173: minimal personal data; only staff/admin export | done | metadata only (no file content); unregistered auth users deleted at sign-in; CSV exports staff/admin only and audited |
| NFR-SE-08 | 20-minute session timeout | done | server (proxy cookie) + client timer; `tests/proxy.test.ts` |
| NFR-RE-01 | Failed sync keeps the old token | done | `finish_sync_run`; `sync.test.sql`, `sync-engine.test.ts` |
| NFR-RE-02 | Codes never duplicated | done | unique constraint + atomic upsert; 500 parallel codes, 500 unique (`code-concurrency.sh`) |
| NFR-RE-03 | Files never deleted or moved | done | no move/rename calls exist; the only DELETE is the app's own failed report copy (D-73); `check-app-properties.mts` confirms names unchanged |
| NFR-RE-04 | Only `appProperties` written to existing Drive files | done | `setDocumentCode` is the only PATCH; live read-back PASS |
| NFR-RE-05 | Excluded folders never coded; partial report copies removed | done | `sync.test.sql`; live forced failure removed its copy |
| NFR-RE-06 | Encrypted daily backup | out of scope | |
| NFR-US-01 | SUS ≥ 68 | out of scope | formal evaluation |
| NFR-US-02 | Confirm/correct a code in < 3 min | partial | one screen, one click (form pre-filled, preview beside it); timed user study is out of scope |
| NFR-US-03 | Error messages say what went wrong and how to fix it | done | DB rule messages surfaced (`db-error.ts`), Google errors mapped (`withGoogle`); e.g. "Someone else changed this document. Reload it and try again." |
| NFR-US-04 | Layout works at ≥ 1024 px | partial | checked at 1280 px in Playwright screenshots; 1024 px not separately checked |

## Blocked items and needs from the humans

| Item | Needed from | Workaround in this run |
|---|---|---|
| Office classification rules (patterns → category/purpose) | WIL Office | Seed **no** rules; all files land in Needs Classification |
| Required fields per category | WIL Office | Seed only `title` as required |
| Office-approved report templates | WIL Office | Test with a sample template created in the test folder |
| SRS/SDD/Proposal `.docx` | Team | FR numbering derived from the prompt summary |

## Out of scope for this run (the remaining 20%)

UC-2.5 OCR (table and disabled entry point only), encrypted daily backup
(NFR-RE-06), audit-log purge after 2 years, SUS/UAT/performance study/OCR accuracy,
production deployment hardening, final wireframe polish.

## Work package log

All branches were merged locally into `development` with `--no-ff` after lint, unit tests and build passed; nothing was pushed (as instructed). The three WP6 branches and two WP8 branches named in the plan were each done as one branch.

| WP | Branch | Status |
|---|---|---|
| WP0 Baseline | `chore/baseline` | done |
| WP1 Database as code | `feature/db-migrations` | done: 4 migrations pushed to `bpdeiggswlzwjqznbkyw`; 51 pgTAP checks + concurrency test pass locally; types regenerated from the linked project. pgTAP on the hosted project could not run: the CLI's hosted runner does not expose pgTAP functions (`plan()` missing). Same migrations pass locally |
| WP2 Auth, RBAC, audit | `feature/auth-rbac` | done: verified live with the bootstrap admin and a refused second account. Found and fixed an invalid `SUPABASE_SECRET_KEY` in `.env.local` (replaced by the user) |
| WP3 Administration screens | `feature/admin-users`, `feature/admin-reference-codes`, `feature/admin-audit-log` | done: verified per role against the real project. Audit date filters now use Manila office days. Test data left behind: inactive category `ZZQ`, its inactive rule, `e2e-*@example.com` profiles |
| WP4 Google connection and initial scan | `feature/drive-connection` | done: connected live with the WIL OAuth client (the first `.env.local` client was another project, "PhishMeNot"; replaced by the user). Initial scan of the test folder: 12 files. `sync-drive` Edge Function deployed (it runs the scan) |
| WP5 Incremental sync | `feature/drive-sync` | done: pg_cron job (every 5 min, due by interval) and Vault invoke secrets on the project; scheduled run pending first due tick |
| WP6 Review, update, incomplete | `feature/review-documents` | done: verified live including Drive appProperties read-back. Test rule `FOUND-U` (EVT/A2) left active in the dev project |
| WP7 Search, preview, dashboard | `feature/masterlist-search` | done: live search, export and dashboard per role. Performance measured in WP9 |
| WP8 Reports | `feature/report-templates` (templates and generation on one branch) | done: live template scan/save, generation in 7.9 s, failure cleanup. Uses a sample template (the office templates are not provided yet). Test data: purpose `C9` (inactive), sample template Doc and `Reports (WIL test)` folder in the test folder |
