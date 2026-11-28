# Security Summary

**Reviewed Files**: 64
**Issues Resolved**: 18

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated Admin Controls | `app/api/ai-status/route.ts`, `app/api/ai-reset/route.ts` | 15 | Provider status inspection and grid-reset (`POST /api/ai-status`, `POST /api/ai-reset`) either lacked admin verification or queried role checks without an authenticated user token. | High | Fixed | Added Bearer token verification and `checkAdmin()` role enforcement across both endpoints, and updated `components/ProviderStatusBar.tsx` to send the admin session token. |
| System Prompt & Schema Exposure | `app/api/brain/get/route.ts`, `app/api/brain/update/route.ts` | 11 | Any signed-in teacher could read `master_prompt` and `blueprint_sql`, and prompt saves updated non-guaranteed single rows without safe versioning. | Medium | Fixed | Restricted `GET /api/brain/get` and `POST /api/brain/update` to verified `app_admin` accounts, switched prompt saves to atomic `.upsert()` with version increment, and scoped `app/page.tsx` so educator sessions do not query admin prompt routes. |
| Direct Client Plan Escalation | `app/api/admin/users/update/route.ts`, `views/MissionControl.tsx` | 1 | Admin Mission Control updated `profiles` role/plan/quota fields directly from the browser client without a dedicated server-side authorization boundary. | High | Fixed | Added `POST /api/admin/users/update` enforcing Bearer auth, `checkAdmin()`, UUID validation, allowlisted plan/role transitions, and quota sync (`free: 12`, `pro: 200`, `enterprise: 999999`), and routed `MissionControl` through it. |
| Webhook Plan Escalation & Signature Parsing | `app/api/webhooks/lemon-squeezy/route.ts` | 13 | Missing `LS_VARIANT_PRO` / `LS_VARIANT_ENTERPRISE` env variables mapped empty `variant_id` keys to `'enterprise'`, and expired plans kept elevated `25`-run limits. | Critical | Fixed | Built variant mapping strictly from non-empty env values, enforced 64-char hex HMAC signatures, required non-empty `event_id`, added Supabase service guards, and aligned fallback limits (`free: 12`, `pro: 200`). |
| Auth Redirect Hijack | `app/auth/callback/route.ts` | 14 | The `next` query parameter was passed directly to `new URL(next, origin)`, allowing protocol-relative `//evil.com` redirects that leak session tokens in the URL fragment. | High | Fixed | Added `sanitizeRedirectPath()` to allow only same-origin relative paths starting with a single `/` and stripped unsafe `next` parameters on fallback redirects. |
| HTML / Script Rendering in Curriculum Text & Math Fallback | `lib/math-renderer.ts` | 75 | Raw HTML tags inside Markdown, `trust: true` in KaTeX, and unescaped strings inside `$<...>$` comparison blocks allowed inline HTML attributes or `javascript:` links to render. | High | Fixed | Disabled `trust` in KaTeX (`trust: false`), escaped raw HTML inside Markdown blocks and math fallback/comparison paths (`escapeRawHtml`), and restricted link/image targets to safe protocols. |
| Unsafe PDF Header Interpolation & Source URLs | `lib/export/artifact-exporter.ts`, `components/chat/MessageItem.tsx` | 621 | PDF export header metadata interpolated tool/document/user strings into `innerHTML`, and `MessageItem` rendered unvalidated `source.uri` links with `new URL()` that could throw on malformed URLs. | Medium | Fixed | HTML-escaped header strings before PDF rendering and validated `source.uri` strictly for `http:` / `https:` protocols without throwing. |
| Untrusted LaTeX Commands | `lib/markdown-renderer.ts` | 60 | KaTeX `trust: true` permitted untrusted links/attributes inside rendered equations. | Medium | Fixed | Set `trust: false` on both block and inline KaTeX calls while keeping full STEM equation fidelity. |
| PostgREST Search & UUID Filter Injection | `lib/rag/rag-pipeline.ts`, `app/api/admin/rag-health/route.ts` | 12 | Curriculum keyword searches and RAG health diagnostics interpolated raw strings/IDs directly into PostgREST `.or()` / `.in()` filters. | High | Fixed | Added `sanitizeSearchKeywords()` to strip PostgREST operator characters (`,().%:*`) before `.or()` matching and filtered `docIds` with strict UUID validation in `/api/admin/rag-health`. |
| Unbounded Rate-Limit Cache & Unvalidated Upload Metadata | `middleware.ts`, `app/api/docs/upload/route.ts` | 10 | Edge rate-limiting held an unbounded in-memory Map and skipped `/api/auth/signup`, `/api/docs/delete`, and `/api/uploads`, while `/api/docs/upload` accepted unchecked MIME types and page counts. | Medium | Fixed | Capped the rate-limit store at 10,000 entries with expired/oldest eviction, covered auth/upload/delete routes in `middleware.ts`, and enforced a strict MIME allowlist and bounded integer page counts on uploads. |
| Internal Diagnostics & Error Disclosure | `app/api/health/route.ts`, `app/api/admin/garbage-collect/route.ts`, `app/api/docs/process/[documentId]/route.ts` | 8 | Health checks exposed diagnostic config state publicly, garbage collection lacked service-role guards, and document processing could echo raw runtime errors. | Medium | Fixed | Restricted detailed health diagnostics to verified admins, guarded service-role routes cleanly, and sanitized 500 error responses. |
| Cron Auth & Broken Digest Query | `app/api/cron/digest/route.ts`, `app/api/cron/reap-stale-jobs/route.ts` | 10 | Empty/unset `CRON_SECRET` could weaken header comparison, `digest` passed a JS query builder instead of excluded values, and teacher/tip strings were interpolated unescaped into email HTML. | High | Fixed | Enforced fail-closed constant-time digest verification (`CRON_SECRET`), replaced the broken subquery with clean set-based SLO filtering, and HTML-escaped email template values. |
| Pagination Bounds Crash | `app/api/explore/route.ts` | 13 | Non-numeric or negative `?page=` parameters caused `NaN` or negative offsets in `.range()`, crashing the public explorer endpoint. | Medium | Fixed | Clamped `page` to `1..1000` with finite integer parsing and capped filter/search query lengths. |
| Document Status Ownership & Payload Size | `app/api/docs/status/[documentId]/route.ts` | 24 | Polling did not validate UUID format or explicit document ownership and returned megabytes of `extracted_text` on every 2-second poll. | Medium | Fixed | Added UUID validation, `getUser` + owner/public/admin checks, and returned `extracted_text` only when `?includeText=1` is requested by `DocumentReader`. |
| Predictable Share Identifiers | `app/api/share/create/route.ts` | 56 | Used `Math.random()` for public share IDs and lacked length caps on `title` / `content`. | Low | Fixed | Switched to Node `crypto.randomBytes()` for 12-character share tokens and bounded input sizes. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Environment Secrets | `lib/env-server.ts` | Server-only resolvers ensure AI provider keys are read strictly on the server and never bundled into client code. |
| Per-User Quota & Capacity Controls | `lib/rate-limit/free-tier-guard.ts`, `lib/translate/quota.ts`, `middleware.ts` | Enforces bounded edge request throttling alongside strict Free Plan limits (`12` daily syntheses and `2` permanent non-deletable 100-page documents). |
| Password Recovery & Public Sign-Up | `app/api/auth/reset-password/route.ts`, `app/api/auth/signup/route.ts`, `lib/auth/auth-error.ts` | Sanitizes redirect origins, supports all legitimate public email domains (`gmail.com`, `yahoo.com`, `duck.com`, etc.) with rate-limit/SMTP resilience, and masks recovery outcomes cleanly. |
| B2B Partner API Access | `lib/auth/api-guard.ts` | Hashes partner `X-API-Key` credentials with SHA-256 and verifies enterprise/admin entitlements before serving `/api/v1/*`. |

---

## PoC Verification

### Unauthenticated AI Grid Control (`/api/ai-status`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Sign-In and Role Check |
| Impact | High |
| Affected File | `app/api/ai-status/route.ts:38` |
| Test Scenario | `POST /api/ai-status` with body `{"action":"reset"}` and no `Authorization` header (and with a teacher-role JWT). |

#### How It Was Fixed
Added `verifyAdminRequest()` requiring a valid Supabase Bearer token and confirming `checkAdmin()` before executing `GET` status inspection or `POST` circuit-breaker resets.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST` arrives at `POST /api/ai-status` | Enters `verifyAdminRequest(req)` |
| 2 | `authHeader` is empty or missing (`app/api/ai-status/route.ts:18-21`) | Returns HTTP `401 Unauthorized` immediately |
| 3 | Teacher JWT resolves `user`, `checkAdmin()` evaluates false (`app/api/ai-status/route.ts:29-31`) | Returns HTTP `403 Admin access required` |

#### Conclusion
**Fix Verified** - Neither anonymous callers nor standard teacher accounts can read internal provider state or reset AI grid circuit breakers.

---

### Empty Env Variant Privilege Escalation (`/api/webhooks/lemon-squeezy`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Flawed Entitlement Mapping |
| Impact | Critical |
| Affected File | `app/api/webhooks/lemon-squeezy/route.ts:13` |
| Test Scenario | Signed `subscription_created` webhook with `attributes.variant_id: ""` when `LS_VARIANT_PRO` and `LS_VARIANT_ENTERPRISE` are unset. |

#### How It Was Fixed
Constructed `getVariantToPlanMap()` dynamically only from trimmed non-empty variant ID environment variables and ignored empty `variant_id` payloads.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Signed webhook JSON with `variant_id: ""` enters `POST` | Passes signature verification and event ID check |
| 2 | `getVariantToPlanMap()` returns `{}` because env vars are unset (`route.ts:13-20`) | `planName` stays `undefined` |
| 3 | `if (planConfig && userEmail)` evaluates false (`route.ts:89`) | Database profile is not upgraded |

#### Conclusion
**Fix Verified** - Unconfigured or blank variant IDs can never grant paid plan entitlements.

---

### Protocol-Relative Open Redirect in OAuth Callback (`/auth/callback`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Redirect Destination |
| Impact | High |
| Affected File | `app/auth/callback/route.ts:9` |
| Test Scenario | `GET /auth/callback?next=//evil.example.com/phish` |

#### How It Was Fixed
Implemented `sanitizeRedirectPath()` rejecting protocol-relative prefixes (`//`, `/\\`) and verifying the resolved origin remains local before constructing the redirect URL and stripping unsafe `next` parameters in fallbacks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET` receives `next=//evil.example.com/phish` | Passed into `sanitizeRedirectPath()` |
| 2 | `trimmed.startsWith('//')` triggers (`app/auth/callback/route.ts:12`) | Resets destination to `'/'` and strips unsafe `next` param |
| 3 | Redirect builds URL against request `origin` (`route.ts:47`, `route.ts:105`) | Redirect stays on `pedagogy-master.vercel.app/` |

#### Conclusion
**Fix Verified** - External domains in `next` are stripped so tokens in redirect URLs remain strictly on the app's own origin.

---

### Raw HTML & Script Injection in Rendered Curriculum Text (`lib/math-renderer.ts`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized HTML Rendering |
| Impact | High |
| Affected File | `lib/math-renderer.ts:83` |
| Test Scenario | `renderSTEM('<img src=x onerror=alert(1)> <script>alert(1)</script> [bad](javascript:alert(1)) **Bold** $\\frac{1}{2}$')` |

#### How It Was Fixed
Configured the Markdown renderer to HTML-escape untrusted raw HTML blocks, disabled KaTeX `trust`, and filtered out unsafe `javascript:` link targets while preserving valid Markdown formatting and LaTeX rendering.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `renderSTEM()` | Math tokens parsed with KaTeX (`trust: false`) |
| 2 | `marked` renderer handles `<img ...>` / `<script>` via `html()` (`math-renderer.ts:110-116`) | Escaped as `&lt;img ...&gt;` / `&lt;script&gt;` |
| 3 | `[bad](javascript:alert(1))` hits `link()` (`math-renderer.ts:117-124`) | `isSafeLinkHref` returns false; rendered as plain escaped text `bad` |

#### Conclusion
**Fix Verified** - Embedded script tags, inline event handlers, and `javascript:` links are neutralized while STEM equations and bold Markdown still render accurately.
