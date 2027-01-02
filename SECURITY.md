# Pratyaksh OS 2027 — Security, Privacy & Data Protection

Phase 06 uses existing verified accounts, email codes and server-managed HttpOnly SameSite Strict cookies scoped to `/api/v1`. HTTPS sets Secure. Loopback HTTP is reserved for development. The API checks the configured origin on mutations, verifies the user with Supabase, compares the expected account, and sets the database identity within each restricted transaction. Only status and duration are emitted as request metrics. The in-process throttle is per server instance. Configure provider and deployment limits before hosting. Sign-out clears browser cookies and attempts provider revocation. Local workspaces and private conflict copies remain on disk. Use separate browser profiles on shared machines. Tombstones retain content and do not constitute permanent erasure.

Version 1.0 | Proposed threat model and control requirements, not a security certification | Related: ARCHITECTURE.md, DATABASE_SCHEMA.md, API_DOCUMENTATION.md, TESTING.md, DEPLOYMENT.md

## 1. Security objectives and boundaries

Private personal planner: confidentiality of study, assignments, research drafts, opportunities, journal, financial logs, travel and fitness; integrity of task/time/mastery records; availability offline and recoverable backups. Treat user file contents, provider responses and AI output as untrusted data. Local browser profile/device owner remains trust boundary: IndexedDB is not encrypted by app automatically, anyone with access to unlocked profile/device may access it. Do not market local-first as end-to-end encryption. Hosted frontend can be public static code unless access gate configured; actual cloud data must never be public. Cloud provider/server administrators and authorized server processes may access cloud records; disclose this at enrollment. Local-first by default, no account or telemetry mandatory.

## 2. Data classification and consent

| Class | Examples | Default / handling |
|---|---|---|
| Public app assets | Icons, CSS, synthetic demo | May cache static assets; no real personal content embedded |
| Personal planning | Tasks, classes, study/topic progress, goals | Local; cloud only explicit enrollment/scope |
| Private work | Paper notes/experiments/feedback, resume links/interview notes | Local; preview before cloud/AI selection; links not uploads |
| Sensitive personal | Journal/mood, finance/fitness, travel | Local only by default, UI previews off; per-module opt-in for cloud, AI particularly restricted |
| Credentials | Session tokens, API keys, OAuth tokens | Auth or encrypted server-only storage; never journal, export, logs or frontend build |
| Prohibited stored inputs | Bank passwords, card details, private API keys in notes, medical diagnoses | Warn not required; no collection fields; no banking/medical automation |

Consent settings stored per workspace, cloud sync choices explicit and previewed; journal and finance excluded by default; prevent dangling sync links to excluded records, or strip link with explicit preview. Changing sync exclusion after data already synced must explain cloud copy retention, offer dedicated approved deletion/purge policy—not silently retain while claiming private. AI context independent of cloud consent: select minimal data, show intent/fields, require permission. Disconnect integrations revokes where supported and removes stored tokens, does not erase already imported records unless requested. No third-party trackers/analytics by default. No user private data in Git, screenshots, errors, crash logs or sample fixtures.

## 3. Threat model and controls

| Threat | Impact | Control / verification |
|---|---|---|
| Browser device shared/unlocked | Local private data exposed | Profile isolation, device lock recommendation, clear local-only warning, optional account switch removal after confirmation; no fake PIN encryption |
| Malicious script/XSS | Read IDB/session, exfiltrate data | Escape user text, sanitize limited markdown HTML, safe URL protocols, restrictive CSP; no unsafe innerHTML, no executing HTML imports; test hostile input |
| CSRF/session replay | Unauthorized changes | Same-origin state-changing handlers, CSRF/origin verification, secure cookie session, verified JWT, short-lived sessions/provider refresh; revoke/sign out appropriately |
| IDOR/cross-workspace references | Expose/modify another user | Verified auth + workspace ownership, composite FKs, RLS, scoped RPC, allowlist entity type and fields; two-user negative tests |
| Race or stale sync | Lost/overwritten data | Local tx/outbox, base versions, idempotency hash, row lock transaction, ordered cursor, manual conflict; no blind last-write-wins |
| Unauthorized AI/tool instruction | Leak/edit personal records | Untrusted imports/provider output, no tools/DB access, selected consent, schema validate, UI proposal only, no raw prompt log |
| API/OAuth token exposure | Takeover/provider access | Server-only env, selected scopes, encrypted token storage, state/PKCE callback, short expiry, rotation/revoke; no browser/local storage token for integrations |
| Malformed/oversized import | XSS/resource exhaustion/corruption | Limit bytes/records/depth/string length; parse as inert data, validate schema and refs, checksum/dedup, preview and recovery snapshot |
| CSV formula injection | spreadsheet execution | Neutralize text cells beginning =,+,-,@ or leading control chars; numeric typed values exported as numbers; test |
| Dependency supply chain | Malicious code | Stable pinned lockfile, audit, license check, review scripts, least dependency footprint, patch verified versions |
| Public deploy/preview | Leak real data | Preview/staging synthetic only, HTTPS and access gate, no personal seed; user confirm host and sharing |
| Database loss/eviction | Loss of year of work | Explicit backup/export, verified restore, cloud backup if enabled, migrations tested, browser eviction warning |
| Abuse/DoS/cost | Unavailable or unexpected bill | Per-owner/IP as appropriate rate/size limits, request timeouts, AI token/cost caps, optional provider disabled by default |

## 4. Authentication and authorization

No authentication required for local-only use; local workspace isolation is convenience, not strong security on shared browser profile. Cloud: Supabase Auth with current supported secure session flow, verify token server-side, no custom password storage or plaintext tokens; choose user-approved login method. Cookies for server session use Secure/HttpOnly where integration supports and SameSite; verify actual provider requirements at implementation, do not promise inaccessible cookies if provider design differs. Never pass session tokens to AI. Rotate/refresh per provider docs; clear session on signout and distinguish unsynced data; isolate accounts and prevent previous user's UI data showing.

Every cloud table has RLS enabled before granting access. Ownership lives in workspaces.owner_id (auth.uid-derived), all children workspace_id composite FK. Use authenticated role and scoped RPC only; no normal service role or bypass. Direct write permissions restricted; synchronized writes go through audited transaction functions. Public/anon denied user data. Example illustrative ownership predicates for read policies (apply full checked migrations rather than assuming this snippet is complete):

~~~sql
alter table public.workspaces enable row level security;
create policy workspace_owner_read on public.workspaces
  for select to authenticated using (owner_id = (select auth.uid()));

alter table public.tasks enable row level security;
create policy tasks_owner_read on public.tasks
  for select to authenticated
  using (exists (
    select 1 from public.workspaces w
    where w.id = tasks.workspace_id and w.owner_id = (select auth.uid())
  ));
~~~

Implement analogous policies for all user-owned tables and strict access on change_log/receipts. Prefer secure invoker transactions with minimal grants; if a security-definer function is unavoidable, pin search_path to trusted schemas/pg_catalog, fully qualify identifiers, revoke PUBLIC execute, grant only intended authenticated role, explicitly check auth.uid + workspace ownership and full mutation registry, prevent raw dynamic SQL injection and ensure no bypass via direct DML. Test with anon, owner, another owner, expired token, forged workspace/user IDs, malicious entity_type and cross-scope refs.

Workspace enrollment and deletion: authenticate, preview data, verify owner, create using verified auth UID; do not trust owner_id from body. Whole workspace deletion explicit confirmation, soft deletion first; purge requires authenticated re-confirmation and backup/export offer, destructive workflow separately audited. Restrict all server reads/writes after deletion except owner approved recovery/purge endpoint/administrative procedure.

## 5. API and input security

- Same-origin routes by default, no permissive credentialed CORS. Verify session on every private handler; state-changing cookie requests require origin/CSRF check; OAuth callback signed/one-time state and scoped redirect validation.
- Validate JSON Zod request and response shapes, unknown fields rejected, bounded dates/enums, schema versions; ownership and referential checks server-side even if local validates. Use parameterized SQL/query builder and allowlisted type registry.
- Body caps, batch 100 operations, pull max 500, constrained date horizon and bounded snapshot/import. Rate limits measured/tuned for single user initially: example 60 core requests/min per owner, 10 AI/min and configurable lower cost budgets, integration preview 10/min; monitor/adjust without logging content. Return 429 Retry-After. Timeout, no infinite retries.
- Server-only generated timestamps and versions; no client user/owner/version override. Error envelopes generic safe request IDs, no SQL stack or private prompt in response.
- HTTPS production, HSTS only after domain HTTPS validated, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin or no-referrer for sensitive routes, frame-ancestors 'none', appropriate Permissions-Policy (camera/mic/location disabled unless explicitly needed; app has no need). Content-Security-Policy default-src 'self', restrict script/style/img/connect to required origins; select nonce/hash strategy compatible with Next.js, no blanket unsafe-inline/unsafe-eval production. Test CSP report-only then enforce; record exact exceptions. No private responses cached by server/CDN/SW; Cache-Control no-store. Ensure service worker version/release does not cache auth callback or API.
- Safe markdown/plain text; do not execute imported HTML, use inert parser/no script evaluation, strip markup/event-handler attributes and reject dangerous links. Avoid rendering untrusted SVG or inline HTML from imports; attachments link-only v1. Validate URLs to http/https (prefer https); no server fetching arbitrary URLs from user/model (SSRF prevention). Provider requests fixed allowlisted endpoints.

## 6. Credential, AI and integration security

Server environment validated at startup or feature route init; optional keys absence disables feature, doesn't crash local app. Only intended public Supabase URL/public anon/publishable key may use NEXT_PUBLIC; rely on RLS, public key not privileged. Never expose service-role token, DB password, OAuth client secret, OpenAI key, encryption master key. .env.local ignored; .env.example placeholders. Use provider secret manager, no logging secrets, regular rotation/revocation and incident procedure. Use separate credentials by environment.

OAuth: user explicitly connects known provider (google-calendar/github only); minimal read scopes and supported flow, one-time hashed state, PKCE where supported, bind to verified workspace/user/provider and short expiry, validate callback and allowed internal redirect. Encrypt provider access/refresh tokens server-side with authenticated encryption and managed key/rotation; access restricted to provider adapter, token never exposed via regular DB/API/sync. If revocation not possible, report and direct user to provider settings; remove stored tokens. No password scraping or browser cookie reuse.

AI: opt-in per workspace and request scope, data minimization, max text/context/output, server provider with timeouts/cost cap, no secret/entire journal/finance by default, selected excerpts only, explicit consent for external provider processing. Treat model response as untrusted schema; no agent tools/SQL/network beyond specified provider call; no writes until revalidated user approval via deterministic domain. Imported task/notes may contain prompt injection; don't follow. Avoid raw prompts/results in server logs; record aggregate request status and token counts only if appropriate. Do not guarantee provider retention/deletion settings; verify current terms/config at enablement and disclose relevant tradeoffs.

## 7. Backup, retention and deletion

Versioned JSON export with private-data warning; no tokens, auth state or raw secrets; include supported records, schema version and checksum for corruption check, not proof of authenticity. User stores backup in trusted protected location; optional encryption via explicitly evaluated feature not claimed v1. Restore validates sizes/types, refs, counts and preview, as new workspace by default, backup existing before approved merge. Browser storage eviction possible; encourage exports. Soft-delete retains tombstones for sync (initial proposed retention 90 days minimum, configured and disclosed), define change_log/receipt retention and cursor expiry; never purge tombstone before clients can reconcile via snapshot. Cloud backups depend on provider plan, verified restore drill needed; data removal from backups subject to provider retention. Permanent deletion requires owner approval, confirm scope, stop sync, purge related rows/link/credentials per reviewed procedure, verify affected workspace inaccessible; explain backup retention caveat. Local data deletion only after export opportunity and explicit confirmation; no automatic wipe on signout.

## 8. Incident response checklist

1. Stop affected optional feature/sync, preserve safe local data and evidence. Disable exposed tokens and revoke/rotate, do not log secrets.
2. Identify affected version/workspace scope and time; inspect sanitized logs/request IDs and audit history; isolate compromised deployment.
3. Notify user clearly, identify what may be affected and immediate next steps. No broad disclosure without consent.
4. Patch and test (RLS/cross-tenant, input, migration or auth); deploy known safe app version, restore only from verified backup without overwrite of newer data; reconcile outbox.
5. Verify fix and affected scope, document incident timeline, residual risks and prevention. Resume only after user-approved recovery when applicable.

## 9. Security release gate

All T23–T27/T31 and relevant tests in TESTING.md run in isolated disposable env. Confirm RLS on every cloud table/RPC, no cross-user data, no privileged frontend token, no private caching, secret scan, dependency/license audit, CSP/CSRF/headers verified, import limits and consent, restore drill. Any auth bypass, data loss, unauthorized transfer, leaked credentials or unreviewed destructive migration blocks release. Review official provider docs and selected OWASP guidance at implementation; adjust controls based on real versions and measurements. This is a plan, not proof of compliance or penetration-test certification.
