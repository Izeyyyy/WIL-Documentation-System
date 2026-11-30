# Design decisions and differences from the SDD

The schema lives in `supabase/migrations/`. It was written from the SDD summary and the
original team's generated `database.types.ts`; this file records where it differs and why.

## Platform

| # | SDD | Implemented | Why |
|---|---|---|---|
| D-01 | Next.js 14 / React 18, `middleware.ts` | Next.js 16.4 / React 19.3, `src/proxy.ts` | Installed versions win; `middleware` is renamed `proxy` in Next 16. |

## Schema

| # | Topic | Decision | Why |
|---|---|---|---|
| D-10 | `reference_imports` table | Dropped | Google Sheets import was removed from scope; no code used it. |
| D-11 | `auth_mode` enum on `drive_config` | Replaced by `drive_mode` (`shared_drive` / `folder`) | Only the OAuth app flow is used. Folder mode is needed for development on a personal My Drive. |
| D-12 | `drive_config.shared_drive_id/_name` | Renamed `root_id` / `root_name` | In folder mode the root is a folder, not a Shared Drive. |
| D-13 | Refresh token storage | Vault secret; `drive_config.refresh_token_secret_id` holds only its id. Read/write through `get_drive_refresh_token()` / `set_drive_refresh_token()`, executable by `service_role` only | Token never reaches the browser or ordinary roles (NFR-SE-03). |
| D-14 | `drive_config.status` | Text with check: `not_connected`, `authorized`, `connected`, `needs_reconnect` | `needs_reconnect` is set on `invalid_grant` (Testing-mode tokens expire after 7 days). |
| D-15 | Folder hierarchy | New table `drive_folders` (id, parent, path, `is_excluded`) | Folder paths, excluded sub-folders and folder-mode ancestry checks are resolved locally instead of per-file Drive calls. |
| D-16 | `reg_status` enum | `unclassified`, `registered`, `excluded`, `removed` (SDD values). The original types' `unregistered` and `ignored` were dropped | Unused; `unclassified` is the Needs Classification queue. |
| D-17 | `sync_trigger` enum | `initial`, `scheduled`, `manual` (original had `webhook`) | No Drive push notifications in scope; the initial scan is recorded as its own trigger. |
| D-18 | `record_status` enum | `complete`, `incomplete` (original had `archived`) | Removal is tracked on `drive_files.registration_status = 'removed'`; records are never archived or deleted. |
| D-19 | `field_source` enum | `user_input`, `document`, `system` (original had `ocr`) | OCR is out of scope. `template_fields.source_key` says which document column or system value fills the field. |
| D-20 | `match_target` enum | Kept `filename`, `folder_path`, `ocr_text` | Same as the original types; `ocr_text` is the SDD's "extracted text". |
| D-21 | `sequence_counters` key | Composite `(category_code, purpose_code, doc_year)` instead of `scope_key` | Matches "SEQ counted separately for each category, purpose and year" and lets the upsert target the PK. |
| D-22 | `generate_document_code` | `INSERT … ON CONFLICT DO UPDATE … RETURNING`; `last_value` has `CHECK (<= 999)` | One statement, row-locked, cannot exceed 999. Concurrency proven by `supabase/tests/code-concurrency.sh` (500 parallel codes, 500 unique). |
| D-23 | Retired codes | No separate table. Counters only go up, so a retired code cannot be reissued; the old code is kept in the `audit_logs` row of the correction | Smallest design that satisfies "retired codes are never reused". |
| D-24 | `documents` columns | Added `confirmed_at/by`, `search_vector` (generated), `office_code` default `WIL`; `category_code`, `purpose_code`, `document_code` are NOT NULL | Unclassified files have no `documents` row; they wait in `drive_files` with status `unclassified`. |
| D-25 | `drive_files` columns | Added `parent_id`, `created_time`, `first_seen_at`, `removed_at`, `app_properties_synced` | Year comes from `created_time` (Asia/Manila); `app_properties_synced = false` marks a pending or failed appProperties write to retry. |
| D-26 | `profiles.id` | FK to `auth.users(id)`. When an Administrator adds a user, the server pre-creates the auth user (email confirmed) so the profile id equals the id Google sign-in will use | Keeps `profiles.id = auth.uid()` for RLS. Supabase links the Google identity to the existing user by verified email. |
| D-27 | `audit_logs.actor_id` | No FK | An FK action would need to update or delete audit rows, which the append-only guard forbids. Failed sign-ins have no profile. |
| D-28 | Audit trigger output | `action` = `INSERT`/`UPDATE`/`DELETE`, `entity_type` = table name; updates store only the changed columns. Updates that only touch bookkeeping columns (`last_login_at`, sync token/time, derived completeness) are skipped | Readable history without noise from every sync run. Application events (sign-in, exports, sync, report generation) are written by the server with descriptive action names. |
| D-29 | Append-only audit log | `BEFORE UPDATE OR DELETE` row trigger and `BEFORE TRUNCATE` statement trigger raise for every role including `service_role` | NFR-SE-05. Consequence: the 2-year purge (out of scope) will need a superuser maintenance job that disables the trigger for that statement. |
| D-30 | Report tables | `report_templates.report_type` checked against the three SRS types; `template_fields` gained `source_key`, `sort_order`; `generated_reports` gained `title`, `purpose_code`, `related_document_ids`, `error_message`, `duration_ms`, `created_at/updated_at`; status `draft`/`generated`/`failed` | Drafts, pre-fill from related documents and generation timing. |
| D-31 | Purposes | Added `group_name` (Internal / University / External) | The SRS groups purposes; the UI shows the group. |

## Integrity rules (database-enforced)

| # | Rule | Mechanism |
|---|---|---|
| D-40 | Role helper ignores inactive profiles | `app_role()` returns null unless `is_active`; `is_admin()`, `is_staff_or_admin()` build on it. |
| D-41 | Code changes only through RPCs | `guard_document_code` trigger: confirmed codes never change; provisional code/status/category/purpose change only inside `register_document`, `confirm_document`, `correct_document_code` (they set the transaction-local `app.code_change`). |
| D-42 | Completeness | `compute_completeness` trigger fills `missing_fields`/`record_status` from `required_field_rules`; changing a rule recomputes that category. `updated_at` only moves on real edits so the concurrency token stays stable. |
| D-43 | Last Administrator | `guard_last_admin` locks all active admin rows before counting, so concurrent demotions cannot both pass. |
| D-44 | One sync at a time | Partial unique index `sync_runs_one_running`; `begin_sync_run()` fails runs older than 30 minutes before starting. |
| D-45 | Reference codes | Never deleted or renamed (trigger); deactivating a code deactivates the rules using it; an active rule cannot point at an inactive code. Format checks: category `^[A-Z]{3}$`, purpose `^[ABC][0-9]$`. Rule patterns must be valid case-insensitive regular expressions. |
| D-46 | Function privileges | `EXECUTE` revoked from `PUBLIC`/`anon` on every function; secrets, auth lookup and `auto_register_file` are `service_role` only. |
| D-47 | Exclude file | Only files still waiting in Needs Classification can be excluded by staff. Provisionally coded documents are corrected, not excluded, because records are never deleted. |

## Testing

| # | Decision |
|---|---|
| D-60 | Database tests run with pgTAP (`supabase test db`) against the local Supabase Postgres (Docker). The full local stack could not start because the CLI pins a PostgREST image tag (`v17.1`) that does not exist, so `supabase db start` (database only) is used. |

## Reports

| # | Decision | Why |
|---|---|---|
| D-70 | Variable-row tables are detected as loop-style placeholders (`{{#name}}`, `{{/name}}`, `{{^name}}`, `{{name[]}}`) and rejected | Google Docs has no native repeating-row marker; these are the conventions a template author would use for one. |
| D-71 | `{{report_code}}` is filled after the copy is registered | The code exists only after registration; if that last fill fails, the record is kept and a warning shown rather than deleting a registered file. |
| D-72 | A report's output folder must be the synced root or a non-excluded folder under it | Otherwise the next full rescan would flag the generated report as removed. |
| D-73 | The only delete the system issues is for a report copy it created in the same request, when generation fails before registration | NFR-RE-03/04 forbid deleting office files; the copy is the system's own partial output. |
| D-74 | Google scope is `drive` (plus `openid email`); no separate `documents` scope | `drive.file` cannot write `appProperties` on existing office files; the Docs API accepts the `drive` scope. |
