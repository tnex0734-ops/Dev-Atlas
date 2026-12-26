---
name: meeting-intelligence
description: Use when consolidating or improving Devatless meeting pages, transcripts, speaker attribution, meeting summaries, decisions, action items, or role-aware meeting context.
---

# Meeting Intelligence Skill

## Product rule
Build one shared Meeting Intelligence experience. Every permitted role sees the same canonical meeting records; the role lens changes relevance and layout emphasis, not data ownership or record identity.

## Reuse and preserve
- Inspect all current meeting pages, meeting services, transcript schemas, demo data, integrations, and route references.
- Reuse working transcript and intelligence logic.
- Preserve original meeting IDs, transcript segments, speaker IDs, timestamps, and links.
- Provide legacy route aliases and keep the full experience discoverable from All Capabilities.

## Meeting experience
- Searchable/filterable list.
- Meeting overview.
- Timestamped speaker transcript.
- Speaker contributions.
- Topic-wise discussion.
- Decisions separated into confirmed/proposed/unresolved.
- Action items with evidence-backed owners/deadlines.
- Unresolved questions and follow-up.
- Source navigation from every important AI insight.

## Role relevance
- Product: customer impact, priority, scope, trade-offs.
- Designer: user insights, design rationale, validation.
- Developer: technical decisions, APIs, architecture, dependencies.
- QA: acceptance criteria, test commitments, risks.
- Operations: rollout, monitoring, reliability and incidents.
- Memory: chronology and decision lineage.
- All: balanced view.

## Reliability rules
- Never invent speaker identities or speaker-to-statement attribution.
- Preserve `Unknown speaker` or supplied labels when identification is uncertain.
- Never invent owners or due dates.
- Keep original transcript immutable; corrections/annotations are separate.
- Distinguish final decisions from suggestions and unresolved topics.
- Label synthetic meeting records as DEMO DATA.
- Respect project-level access controls and transcript privacy.
