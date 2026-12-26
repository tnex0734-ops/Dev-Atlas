# PM Intelligence — repeatable hackathon demo

## Demo data truth labels
- `product-feedback.csv` contains 18 synthetic records. They are not real customer reviews and do not point to live customer profiles.
- `competitor-intelligence-demo.json` contains four pre-curated examples based on official public Linear and Notion release pages. These were researched and captured as fixtures; the running app has not fetched them live. The UI must show `Source-backed demo fixture` rather than `Live sync`.
- Live import mode must show connector status and last successful fetch separately from fixture mode.

## Three-minute walkthrough

### 0:00–0:25 — PM home
1. Select the Product role.
2. Open Product Home.
3. Show the concise actionable modules: New feedback, Emerging problem clusters, Competitor changes, Decisions needed.
4. Every count must be computed from the imported fixture records, not typed into the UI.

### 0:25–1:20 — Customer feedback
1. Open Feedback Intelligence.
2. Import `demo-data/product-feedback.csv`.
3. Show an import preview with 18 valid synthetic records, field mapping, duplicate check and a clear synthetic-demo label.
4. Commit the import to the demo workspace.
5. Open the navigation-state cluster; show its representative records, ratings, date range and topic rationale.
6. Open the upload-status cluster and show representative feedback.
7. Correct an AI theme label and demonstrate that the PM's correction is persisted.
8. Promote one reviewed cluster to the existing problem-cluster / PRD flow. Do not create a disconnected issue system.

Expected fixture topics (verify by parsing actual fixture contents):
- Navigation state: 4–5 records depending on cluster normalisation.
- Upload status: 4 records.
- Meeting follow-up: 3 records.
- Documentation discovery: 3 records.
- Integration status: 2 records.
- Onboarding: 1 record.
The app must calculate actual counts and may merge related labels; these values are fixture QA expectations, not hardcoded dashboard metrics.

### 1:20–2:30 — Competitor intelligence
1. Open Competitor Intelligence.
2. Show Linear and Notion watchlist cards.
3. Open a Linear Signals (Preview) update dated 17 Dec 2026.
4. Open its official changelog source link.
5. Show the evidence-based confirmed description separately from the PM-oriented interpretation.
6. Open the Linear Documents update dated 3 Dec 2026 and Notion Custom Blocks update dated 16 Dec 2026.
7. Show that each item is labelled `Source-backed demo fixture — not a live fetch`.
8. Show the source registry and the control to add a competitor's official changelog/RSS URL for future live monitoring.
9. Create a product insight from one reviewed competitor event, clearly marked as a human-reviewed interpretation.

### 2:30–3:00 — Decision outcome
1. Show the PM decision queue.
2. Link the accepted feedback cluster and reviewed competitor insight to an existing roadmap/requirements record.
3. End on the evidence trail: original feedback/source -> cluster -> insight -> PM decision/PRD.

## Live-mode acceptance
- CSV import always works without credentials.
- Google Play reviews require an authorised developer account and the Android Publisher OAuth scope.
- Apple App Store Connect reviews require an authorised App Store Connect API key / app access.
- Public RSS/Atom and official changelog fetches must respect robots directives, terms and rate limits.
- Live connector errors must not silently fall back and label fixtures as live.
- Source URL, title, publishedAt (nullable), fetchedAt, content hash and connector status must be retained.
- Competitor claims must separate `confirmed`, `inferred` and `uncertain`.
- No claim of universal web scraping or whole-web coverage.
