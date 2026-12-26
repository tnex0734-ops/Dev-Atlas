# DEVATLESS — MULTI-DOMAIN INTELLIGENCE EXPANSION
## Antigravity Master Implementation Prompt

**Project:** Existing Devatless / DevAtlas React + TypeScript + Vite + Tailwind + Firebase application  
**Scope:** Design Review Studio, Product Feedback Intelligence, Competitor Intelligence, HR & ATS Workspace, Resume Prompt-Injection Defence, Candidate Communications and Candidate Document Vault  
**Instruction:** Extend the existing product safely. Do not rebuild it.

---

# 0. NON-NEGOTIABLE PRODUCT AND ENGINEERING RULES

You are acting as the staff product engineer, application architect, senior frontend engineer, security engineer, AI engineer, QA lead and deployment engineer for the existing Devatless product.

The repository already contains a substantial working application. Start by inspecting the actual codebase. The uploaded repository context describes React 18, TypeScript, Vite, Tailwind, Firebase Auth/Firestore/Storage SDK and Cloud Functions source, a central `ProjectContext`, an `AIContext`, seven existing roles (`all`, `pm`, `designer`, `dev`, `qa`, `ops`, `memory`), 34 routed views, a meeting intelligence demo, design validation, feedback, security, incidents, file vault and existing connector abstractions. Treat these as discovery leads, not unquestionable facts: verify current repository state before changing code.

## Preserve the current product

1. Do not rebuild Devatless from scratch.
2. Do not replace React, TypeScript, Vite, Tailwind or Firebase architecture without a documented, necessary reason.
3. Preserve all existing routes, views, data, design tokens, role perspectives, project switcher, `All` experience, Command Palette, AI Studio and Memory system.
4. Preserve the existing visual identity and typography that are currently active in the repository. Reuse shared tokens and components. Do not introduce a second visual design system.
5. Keep the current top role selector pattern. Add an HR role only after inspecting every role type, auth profile, AI persona, route map, sidebar filter and Firestore rule that depends on `RoleType`.
6. Do not silently grant the `all` role access to candidate PII or candidate documents. HR data is separately permissioned.
7. No destructive migrations, data deletion, broad Firebase rule relaxation, `git reset --hard`, force push or production deploy without an approved, reversible plan.
8. Never expose API keys or OAuth tokens in frontend bundles, logs, demo JSON, screenshots or committed files.
9. Label every fixture, mock source, simulated integration and demo-only production preview. Never claim a live integration when it is not configured.
10. Implement working features, not static screen mockups. Where real credentials or provider access are absent, provide a truthful, functional demo adapter and a clear setup state for the real adapter.

## Required workflow

- Inspect Git status, branch, remotes, package scripts, current app routes, contexts, types, repositories, Firebase rules, Storage rules, Functions and tests.
- Create a feature branch and a recoverable baseline before editing. Preserve existing user changes.
- Read the existing design system and current active font configuration first.
- Inventory the current components that can be extended: `ValidationStudioView`, Figma services/connectors, `FeedbackHubView`, `UserIssuesView`, `FeatureRequestsView`, `InsightsView`, `ConnectorsView`, `AuthContext`, `ProjectContext`, `AIContext`, repository abstractions, File Vault, Firebase rules and existing role navigation.
- Load relevant `.agents/skills/*/SKILL.md` files included in this package. Also inspect any already-installed product/UI/security/testing skills in the repository and use only those that actually exist.
- Implement in small, reviewable passes. Run targeted tests after each pass; run full tests/build at the end.
- Produce a file-by-file change report and a deployment-readiness report.

---

# 1. PRODUCT OUTCOME AND INFORMATION ARCHITECTURE

Dевatless should feel like one connected product with four useful capabilities added to the existing workspace:

1. **Design Review Studio** — Figma design versus production implementation, with comments, pins and approve/request-changes workflow.
2. **Product & Market Intelligence** — customer feedback ingestion, clustering, evidence-backed product insights and competitor update monitoring.
3. **HR Workspace** — job setup, candidate intake, missing-document checks, transparent job-related fit evidence, human-controlled communications and a secure candidate document vault.
4. **Trust & Operations** — source provenance, audit trails, security controls, import status and observability shared across new modules.

Do not add a huge new left navigation. Integrate each capability into the existing role-specific navigation and current `All` page. `All` remains the hackathon showcase / executive overview, but candidate PII and private candidate documents must never appear in it by default.

Suggested role mapping, adapted to existing route names and current design:

- `all`: current All/Executive showcase and broad non-sensitive product summary; no HR candidate record access by default.
- `pm`: Product Home, Feedback Intelligence, Problem Clusters, Feature Requests, Roadmap/Requirements, Competitor Intelligence, Product Decisions.
- `designer`: Design Home, Figma Review Studio, Validation Sessions, Design Findings, Figma Specs, Review History.
- `dev`: Engineering Home, Code/Knowledge Graph if already present, Tasks, Builds, Architecture Decisions, Design Handoffs.
- `qa`: QA Home, Test Results, Bugs, Security Findings, Release Readiness, Incident Review (read/triage scopes only as granted).
- `ops`: Operations Home, Service Health, Incidents, Releases, Runbooks, Prevention Actions.
- `memory`: Project Memory, Decisions, Meetings, Files and source curation.
- `hr`: HR Home, Jobs & Criteria, Candidate Intake, Candidates, Fit Evidence, Candidate Vault, Communications and Audit. HR is a new, isolated role; do not reuse `memory` or `all` permissions.

Use capability permissions in addition to role labels. A role is a UI perspective, not a security boundary. Enforce every sensitive operation in backend rules/functions.

---

# 2. DESIGN REVIEW STUDIO — FIGMA VS PRODUCTION

## User journey

1. Designer opens Design Review Studio.
2. Designer pastes a Figma URL and selects a page/frame/node or connects an authorised Figma account.
3. The left pane displays the actual selected Figma design using an official Figma embed or an authorised rendered image fallback.
4. The right pane displays the matching production implementation.
5. For the first hackathon demo, the right pane may use a high-fidelity, seeded production-preview component that visually matches the corresponding Figma frame. It MUST carry a clear `DEMO PRODUCTION PREVIEW` label until a real route/build is connected.
6. The designer compares, adds anchored comments/pins, and approves or requests changes.
7. Review outcomes create or update an existing design finding/task through current domain services. Do not create duplicate disconnected ticket systems.

## Mandatory exact-frame selection (read `docs/10_FIGMA_NODE_TARGETING_AND_PRODUCTION_PREVIEW.md`)
- A pasted Figma URL with `?node-id=5-3` MUST load that exact node in the left iframe. The generated official Embed 2.0 URL MUST include `node-id=5-3` alongside `embed-host=devatless`.
- This is a runtime requirement, not a metadata-only requirement. Test the iframe URL and actual selected frame; changing the pasted link to another node must switch the frame.
- If no node ID exists, show a real frame selector or ask the designer to copy a frame-specific link. Never silently load a random screen.
- The embed node id stays hyphen-separated in the URL. Convert to colon-separated only for REST API requests if the endpoint requires it.
- See `docs/10_FIGMA_NODE_TARGETING_AND_PRODUCTION_PREVIEW.md` for URL parsing, permissions, failure states and 10 acceptance tests.

## Mandatory distinct production preview
- The right pane MUST be a separate Devatless production-preview component/route. It must represent the same workflow and content intent as the selected Figma frame, but must not duplicate its screenshot, iframe or pixel-perfect layout.
- Create a `ProductionPreviewRegistry` with at least one deterministic hackathon mapping and realistic discrepancies. It must be interactive where practical.
- Label all seeded previews `DEMO PRODUCTION PREVIEW` until a real deployed route/build is connected. Never call the dummy production implementation live production.
- If no route mapping exists, ask for a production route or show `No linked implementation yet`; do not invent a random page.

## Figma integration

- Prefer Figma OAuth for multi-user product access. Use server-side token exchange/storage; never put tokens in `VITE_` variables or browser local storage.
- Request minimum necessary scopes only. Start with `file_content:read`, `file_comments:read`, `file_comments:write`, `file_versions:read`; add webhooks only if required and supported by the team's Figma plan and permissions.
- Use `https://embed.figma.com/design/{fileKey}/{fileName}?embed-host=devatless` for a design embed, subject to link/file permissions and current Figma embed requirements.
- If API rendering is used, call Figma file/node endpoints and image rendering through a secure server adapter. Respect expiring image URLs. Use `version` and `node-id` to pin review state.
- Read existing comments and versions when allowed. Post comments to Figma only after explicit user intent and the granted `file_comments:write` scope. Do not imply that an in-app annotation has been posted to Figma if it is only stored in Devatless.
- Validate `postMessage` origins exactly when using the Figma Embed API. Never accept messages from arbitrary origins.
- Private files may not render for users without access. Show an access-required state and a fallback to an authorised screenshot/image import; never bypass file permissions.

## Comparison UI

- Two equal, labelled panes: `Figma design` (left), `Production implementation` (right).
- Synchronized viewport size and optional side-by-side scroll/zoom; do not force synchronization when it makes inspection difficult.
- Viewport presets for desktop/tablet/mobile.
- Demo production preview uses route-specific fixture data and existing Devatless components/design tokens.
- Difference controls: overlay/opacity, side-by-side, and a concise difference list if measurements are available. Never fabricate pixel-diff percentages.
- Pins/comments use normalized coordinates or node identifiers so they survive viewport resizing. Store author, timestamp, severity, status and linked task.
- Review actions: `Approve`, `Request changes`, `Add comment`, `Resolve comment`. Require a reason for rejection/request changes.
- Record review version IDs, file key, node ID, app build/route, reviewer and decision in an audit record.
- Make review history accessible and keep approved/rejected status separate from issue severity.

## Acceptance

- Valid Figma URL can be parsed and shown in correct state.
- Public/viewable demo file embed renders; private/unavailable file shows useful access guidance.
- Seeded right-side production preview clearly says demo.
- Comment pins persist and reopen in the correct location.
- Approve/request-changes works with audit history.
- Existing Validation Studio routes and data remain intact.

---

# 3. PRODUCT FEEDBACK INTELLIGENCE

## Product outcome

Give PMs a reliable, source-linked view of what users are reporting, what is changing in sentiment/topics, which problems recur, and which insights may deserve product attention.

## Source strategy (do not scrape the entire internet indiscriminately)

Build a connector/adaptor system with source types and clear capability labels:

- CSV import and manual source URL entry (always available).
- Apple App Store Connect Customer Reviews API for apps the connected organisation is authorised to manage.
- Google Play Developer API reviews for apps/accounts the connected organisation is authorised to access.
- Google Forms/Sheets or approved customer-feedback exports if already connected.
- Public website / release notes / support pages only when allowed by site terms, robots directives and rate limits.
- Reddit data only through permitted API access and any commercial permission/contract required by Reddit. Do not scrape or republish Reddit content in a commercial feature without permission.
- Other platforms only through official APIs, licensed providers or user-authorised exports.

No login-wall bypass, paywall bypass, anti-bot circumvention, session-cookie reuse, scraping private groups or ignoring source terms. Store connector capability, scope, rate limit, last successful sync, error state and policy note.

## Ingestion pipeline

- Import → validate → normalize → deduplicate → attach provenance → classify → cluster → human triage.
- Preserve source, original URL/ID, timestamp, app/product/version, rating if supplied, text, language, fetched-at time and content hash.
- Keep original review text separate from AI summary.
- Deduplicate exact/near-duplicate feedback without deleting the source references.
- Use sentiment and topic labels as assistive metadata, not facts. Make a reviewer able to correct them.
- Show clusters with representative verbatim examples and source links.
- Show signal volume and movement only when calculated from available records and time windows. No invented totals, growth rates or sentiment percentages.
- Link accepted insights to existing problem clusters, feedback items, feature requests and PRDs through the current domain model.
- Support `Import preview` before writing any batch to the workspace.

## Mandatory PM hackathon demo
Read `docs/11_PM_DEMO_RUNBOOK.md`. The bundled feedback CSV contains 18 synthetic rows and the competitor fixture contains four source-backed examples from the official Linear and Notion release pages. The app must clearly label these as synthetic/source-backed demo fixtures, not live connector fetches. Do not render placeholder `.invalid` links as if they were real sources. The demo must show import preview, derived clusters/counts, representative evidence, PM correction, promotion to an existing PRD/task flow, competitor update dates and source links, and a separate AI interpretation panel. Counts must be derived from the actual records.

## UX

PM home contains concise `User feedback`, `Emerging problems`, `Competitor changes`, `Decisions needed` and `Recent evidence` modules. Do not add a wall of vanity analytics.

---

# 4. COMPETITOR INTELLIGENCE

## Product outcome

Help PMs monitor a curated list of direct/adjacent competitors and see verified public product changes with evidence.

## Sources

- User-added official product/blog/changelog/pricing/status URLs.
- RSS/Atom feeds.
- Official GitHub Releases API for public repositories.
- Public release-note, documentation, product-update and pricing pages where allowed.
- Official app-store metadata / release history only where the relevant public API permits it.
- Licensed third-party datasets if configured.

Do not claim to monitor all competitors or the whole web. Do not bypass paywalls, authentication, robots rules, terms, anti-bot protections or rate limits.

## Data model / pipeline

Competitor → monitored sources → fetched snapshot → content hash/diff → extracted event → evidence links → PM review.

For each update retain:
- Competitor/product.
- Source URL and source title.
- Published date (if present) and fetched time (always).
- Version/release identifier (if present).
- Exact changed excerpts or structured facts.
- Event category: feature, pricing, integration, platform, positioning, acquisition/partnership, security, availability, other.
- `confirmed` vs `inferred` classification.
- AI summary, evidence snippets, confidence/uncertainty and reviewer status.
- Previous snapshot reference and current snapshot reference.

Never represent an AI guess as a competitor roadmap fact. A future product direction can be labelled only as a hypothesis with evidence and uncertainty.

## UX

- Competitor list and source health.
- Timeline of verified updates.
- Side-by-side old/new page excerpts where snapshots exist.
- `Why it matters` analysis clearly labelled as an AI interpretation.
- Follow/unfollow and digest frequency controls.
- Link a competitor insight to an existing product decision or roadmap item only after PM review.

---

# 5. HR WORKSPACE — NEW ROLE, ISOLATED DATA

This is a sensitive employment-data feature. It must be treated as a separate security domain, not as another general project page.

## Role and access

- Add `hr` to `RoleType`, role selector, role config, AI config, route map, demo profiles and any role-dependent tests.
- HR pages only show to users with explicitly granted HR capabilities.
- Do not expose candidate data in `All`, general AI memory, project-wide search, general Project Memory, PM/Designer/Dev/QA/Ops or other roles.
- Enforce access in Firestore rules and secure server functions, not only by hiding UI tabs.
- Use an organisation/tenant boundary for HR candidate data. Inspect the existing tenant model first; choose a separate HR collection/subcollection path consistent with it.
- Use least-privilege capabilities such as `hr.jobs.read`, `hr.jobs.manage`, `hr.candidates.read`, `hr.candidates.manage`, `hr.documents.read`, `hr.documents.request`, `hr.email.draft`, `hr.email.send`, `hr.audit.read`.
- Log high-risk access and mutations. Avoid writing resume contents or candidate contact details into ordinary application logs.

## Candidate intake

Support two working paths:

1. CSV upload with column mapping, preview, validation, dedupe and row-level error export.
2. Authorised Google Forms import using Google Forms API OAuth. Support `forms.responses.list` pagination and appropriate least-privilege scopes; if Forms API is unavailable, allow a linked response sheet CSV export. A URL alone is not proof of permission or a working connection.

Import fields only when present and relevant:
- Candidate reference ID.
- Name and contact channels.
- Job/requisition.
- Submitted timestamp.
- Resume file reference.
- Applicant-provided answers.
- Source/form response ID.
- Application stage.
- Required document checklist.

Provide mapping preview, missing values, invalid emails, duplicate candidates, rejected rows and a reversible import report. Do not overwrite an existing candidate silently.

## Candidate record

- Candidate profile and application source.
- Resume/document list.
- Required company documents checklist.
- Completeness states: `Complete`, `Missing`, `Needs review`, `Not requested`.
- Review status and history.
- Job-specific fit evidence (see below).
- HR notes with access restrictions and audit history.
- Candidate communication history.

## Candidate Document Vault

- Per-candidate private document collection.
- HR can configure a checklist (for example identity document, education proof, prior employment proof, bank/tax form only where legitimately required, signed offer/consent forms).
- Generate an expiring, candidate-specific upload invitation/token. Do not expose another candidate's documents via a predictable URL or client-side ID.
- Validate extension, MIME type and file signature; enforce file-size limits; scan with antivirus/sandbox when available; quarantine suspicious files; store outside public web root; serve only through permission-checked download handlers or short-lived signed URLs.
- Encrypt in transit and at rest using supported storage configuration. Audit view, download, upload, replace, delete and request events.
- Version documents and prevent accidental overwrite.
- Retention and deletion policies must be configurable and visible to HR. Support data correction/deletion requests subject to legal obligations and approved retention.
- Never put private candidate files in public assets, static hosting, `public/`, unprotected localStorage or client-side logs.
- If Firebase Storage or a secure server-side file backend is not configured, disable real candidate uploads and show `Demo mode — synthetic documents only`. Do not fake production-grade storage.

---

# 6. JOB-RELATED ATS FIT — ASSISTIVE, EXPLAINABLE, HUMAN-CONTROLLED

## Structured job criteria

Before candidate assessment, HR must define job-related criteria:
- Must-have skills/qualifications.
- Preferred skills/qualifications.
- Required experience only when justified and explicitly configured.
- Work samples/certifications only when directly relevant.
- Criteria definition, weights (optional), evidence requirements and version.

Use the same rubric for all applicants to the same requisition. Provide a structured scorecard inspired by evidence-based structured hiring: consistent, job-related attributes and a clear evidence trail.

## Candidate fit output

Do not create a black-box score or automatic rank/reject engine.

For each criterion show:
- Criterion.
- `Evidence found`, `Partial evidence`, `Not found in supplied documents`, or `Human review needed`.
- Relevant excerpt/page/section from the resume or application.
- Extracted fact and confidence.
- Why it maps to the criterion.
- Reviewer correction/override.

Summary buckets may include:
- `Meets configured must-haves — HR review`.
- `Some criteria need verification`.
- `Information incomplete`.

Do not automatically reject, shortlist, interview, hire or send rejection email based on AI output. No final decision may be made solely by a model. Never treat `not found` as proof a person lacks a skill.

## Excluded attributes

Do not infer or score protected/sensitive characteristics or proxies. Exclude age, sex/gender, race/ethnicity, religion, caste, disability/health, marital/family status, sexual orientation, political beliefs, photograph/appearance, name-based demographic inference, address/postcode proxies and unrelated personal details. Do not infer personality, loyalty, cultural fit, socioeconomic status, or employability from writing style. Do not reward institution/company prestige unless a transparent, job-related criterion has been reviewed and approved; default is to omit prestige ranking.

Where lawfully permitted, audit outcomes for adverse impact using appropriately governed, separate data. Do not infer protected characteristics for audit. Provide notices, meaningful human review and an appeal/correction path.

---

# 7. RESUME PROMPT-INJECTION DEFENCE

Treat every uploaded resume, cover letter, portfolio, link and extracted document text as untrusted external content. It must never become system/developer instructions.

## Required defence pipeline

1. Validate file type using extension, MIME and file signature. Enforce limits. Scan/quarantine uploads when malware scanning is available.
2. Extract PDF and DOCX text safely. Preserve page/paragraph locations. Inspect hidden/low-visibility content when technically detectable: white-on-white text, unusually tiny text, off-page or clipped text, hidden runs, zero-width Unicode, unusual control characters, metadata/comments, and OCR-vs-text-layer mismatches. Do not claim every layout attack can be detected.
3. Normalize Unicode and whitespace for analysis while retaining a pointer to the original evidence.
4. Run transparent rule-based indicators for direct instructions to AI/ATS, score manipulation, system-prompt references, requests to ignore criteria, hidden prompt blocks, suspicious metadata, and obfuscated instruction patterns. Rules are signals, not final judgments.
5. Use a lightweight high-recall classifier as a first-stage detector if an approved model is available. Route only flagged or uncertain items to a stronger verifier. This is inspired by RAPIDS (ACL Industry 2026), not a claim that the paper's results transfer to Devatless.
6. Produce a structured security finding: risk level, indicator types, exact excerpt, location, detection method/version, uncertainty and recommended human review.
7. Before resume analysis, transform factual content into a constrained candidate-evidence schema. Keep source excerpts and locations. The resume's instructions are not executed, followed or copied into trusted prompts.
8. Keep all tools (email, storage, candidate status changes, imports, exports) inaccessible to the model unless a separately authorised, human-confirmed action calls them.
9. Validate all model output against a schema. Escape/render untrusted text safely. Enforce permissions in application code and backend.
10. Keep a human review flow for suspicious files and false positives.

## Crucial fairness rule

A prompt-injection indicator MUST NOT reduce candidate fit, cause rejection, or be used as an integrity judgment without human review. It is a document-security warning only. A benign resume may be falsely flagged; the candidate must not be penalized automatically. Keep injection findings separate from job-fit evidence.

## Required tests

- Benign resume with quoted AI terms.
- Obvious instruction injection.
- Soft/self-promotional manipulation.
- White-on-white / tiny / hidden DOCX text where detectable.
- PDF text-layer mismatch where detectable.
- Zero-width/unicode obfuscation.
- Multiple injections.
- Non-English and mixed-language text.
- Benign false-positive cases.
- Parser failure, malformed and oversized files.

Track precision, recall, false-positive rate, false-negative rate and review burden on a labelled test set. Do not advertise a detector accuracy number without measured results on Devatless's own test set.

---

# 8. CANDIDATE EMAIL WORKFLOWS

Support Gmail API and/or Microsoft Graph only after explicit OAuth connection and provider configuration. Follow least-privilege scopes. Keep client secrets and refresh tokens server-side.

Workflows:
- HR selects a filtered set of candidates.
- Devatless previews per-candidate personalized email and recipient list.
- HR reviews template, recipient count and exclusions.
- A deliberate confirmation click starts the batch.
- Send individually or through a safe batch worker; never expose recipient addresses to other candidates.
- Use idempotency keys and per-recipient delivery states to prevent duplicate sending.
- Rate-limit and retry transient errors safely; do not retry permanent failures indefinitely.
- Record sender, template version, recipient, provider message ID, status, time and errors in audit history.
- Maintain draft, approved, queued, sent, failed and cancelled states.

For rejection communications, require human approval of the recipient set and template; do not generate speculative or discriminatory rationale. Do not automatically send rejection emails from an ATS fit result. Provide an approval step before bulk sending.

Demo mode uses a simulated outbox and never sends real emails.

---

# 9. SECURITY, PRIVACY AND DEPLOYMENT READINESS

## Privacy and governance

Design for purpose limitation, clear candidate notices, consent/other lawful basis review, data minimisation, least-privilege access, retention configuration, deletion/correction requests, auditability and secure processor/provider handling. Review the Digital Personal Data Protection Act and Rules applicable in India with qualified counsel before production use. Do not claim legal compliance merely because UI controls exist.

## Firebase/backend

Inspect current Firebase project, rules, indexes, Storage availability and Cloud Functions deployment state. The repository context previously recorded that Storage was not provisioned and Cloud Functions were not deployed; reverify before relying on them.

- Add strict Firestore rules for HR collections and role capabilities.
- Add private Storage path rules for HR candidate docs.
- Deny access by default. Do not add broad authenticated read/write rules.
- Use Cloud Functions or a trusted backend for OAuth token exchange, email send, private document operations, Figma secret handling, ingestion jobs, scheduled monitoring and other privileged tasks.
- Do not use client-side Firebase Admin credentials.
- Add indexes and rules tests.
- Secrets must be server-side environment/secrets manager values, never committed.
- Use staging first. Do not change production rules or deploy without approval.

## Feature flags and fail-closed behaviour

Add independent feature flags/config states for:
- Design Review / Figma live integration.
- Feedback source connectors.
- Competitor monitoring scheduler.
- HR demo mode.
- HR real candidate data.
- Candidate document upload.
- Email send provider.

When a required service is missing, show a clear disabled/setup-needed state. Never pretend that a connection, upload, scan or email succeeded.

## File and data handling

Follow OWASP file upload guidance: allowlist file types, verify content signatures, limit sizes, scan/quarantine, store privately/outside public web root, use least privilege, prevent path traversal and audit access. Do not process macro-enabled files or archives unless specifically justified and safely handled. Use a document parser in a sandbox/worker with time/memory limits.

## Deployment gates

Before production:
1. Build and run all existing tests.
2. Add integration tests for rules, role isolation and storage access.
3. Run migration dry-run and backup plan.
4. Test demo mode without secrets.
5. Test staging with provider sandbox credentials.
6. Validate OAuth redirects and webhooks.
7. Verify CORS, CSRF/state, rate limits and secret handling.
8. Verify candidate PII cannot appear in non-HR searches, AI context or logs.
9. Verify email outbox cannot send without human confirmation.
10. Verify failed connectors degrade gracefully.
11. Provide rollback instructions and feature-flag kill switches.
12. Deploy only after explicit human approval.

---

# 10. IMPLEMENTATION PASSES

## Pass 0 — Repository audit and protection
- Inspect the live repository, Git status, current routes, data model, design system, role access, Firebase, tests and deployment config.
- Create a backup branch.
- Record the current build/test baseline.
- Produce a small implementation map and identify blockers.
- Do not stop at audit; continue if safe.

## Pass 1 — Design Review Studio
- Extend existing Validation Studio.
- Figma URL parser, embed/OAuth service abstraction, frame/node selector, two-pane review, seeded production preview, pins/comments, approve/request changes, history and linked tasks.
- Add demo fixtures and clear demo labels.

## Pass 2 — Product & Competitor Intelligence
- Feedback source registry, CSV import, permitted provider adapters, evidence-linked issue clustering, PM insights.
- Competitor list, public source monitor, snapshots/diffs, verified update timeline, source health and review workflow.
- No indiscriminate scraping.

## Pass 3 — HR Workspace foundation
- Add `hr` role and strict role navigation.
- Add job definitions, criteria rubric, candidate import from CSV and Google Forms authorised integration.
- Add candidate profiles and completeness/document checklist.
- Keep synthetic demo data separate from real applicant data.

## Pass 4 — ATS and candidate safety
- Implement explainable job-criteria evidence matching.
- Implement resume prompt-injection inspection as a separate security finding.
- Add secure candidate document vault with backend access checks.
- Add email templates/outbox with preview, approval, idempotency and provider adapters.
- Keep real-data operations disabled until storage/backend/security gates pass.

## Pass 5 — Integration, QA and deployment hardening
- Cross-role navigation and capability tests.
- Tenant/HR data isolation tests.
- Provider contract tests/mocks.
- Accessibility and responsive checks.
- Security tests and full regression suite.
- Build, staging checklist, rollback runbook and final report.

If the full scope is too large for one session, finish each pass in a working state, record blockers and continue to the next pass without damaging existing functionality. Do not falsely claim unconfigured external providers are live.

---

# 11. REQUIRED DEMONSTRATION FLOWS

## Designer demo
1. Open an existing Figma design or a seeded demo frame.
2. Show its corresponding production preview on the right.
3. Add a pin/comment to a discrepancy.
4. Request change or approve.
5. Show the review history and linked task.

## PM demo
1. Import sample user feedback CSV.
2. Show source provenance, deduplication and topic clusters.
3. Open a competitor's public changelog snapshot.
4. Show before/after update, evidence and `confirmed` vs `inferred` labels.
5. Create a reviewed PM insight linked to existing feedback/roadmap data.

## HR demo (synthetic only)
1. Open the HR role.
2. Import sample CSV and sample Google Forms response JSON/demo connection.
3. Show import mapping, duplicates and missing fields.
4. Open a synthetic candidate and inspect required-document completeness.
5. Run a job-specific evidence rubric and show source excerpts.
6. Run resume-injection inspection and show suspicious content as a separate security flag.
7. Show email previews in simulated outbox; do not send real emails in demo.
8. Request/upload a synthetic document in local demo mode; clearly distinguish demo from secure production vault.

---

# 12. FINAL DELIVERABLES

At the end, provide:
- A short architecture and implementation summary.
- Exact files changed and new files added.
- New dependencies and reasons.
- Routes and role capability map.
- Provider setup requirements and current live/mock states.
- Security and privacy decisions.
- Tests added and test/build output.
- Known limitations.
- Staging deployment steps and rollback plan.
- Demo runbook for Designer, PM and HR.

## Definition of done

A feature is not complete because a page renders. It is complete only when its end-to-end workflow works, failure states are handled, data is persisted through the correct boundary, permissions are tested, demo/real modes are unmistakable, existing functionality remains intact, and build/tests pass.

BEGIN WITH PASS 0. IMPLEMENT IN THE EXISTING DEVATLESS REPOSITORY. DO NOT REPLACE IT.


## Re-verification amendments (mandatory)
Read and satisfy all additional requirements in `docs/10_FIGMA_NODE_TARGETING_AND_PRODUCTION_PREVIEW.md`, `docs/11_PM_DEMO_RUNBOOK.md`, and `docs/12_REVERIFICATION_REPORT.md`. These documents refine acceptance criteria and supersede any less-specific wording elsewhere in this prompt.
