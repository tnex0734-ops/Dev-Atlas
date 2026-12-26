# Meeting Intelligence — One Shared Experience

## Product rule

There should be one Meeting Intelligence destination available to all roles subject to project permissions. Do not maintain separate duplicate meeting pages for Product, Design, Engineering, QA, or Memory. The same meeting, transcript, speaker attribution, decisions, and actions remain canonical; the active role lens only changes which highlights appear first.

## Core structure

- Meeting list/search/filter.
- Meeting overview.
- Transcript.
- Speakers.
- Discussion topics.
- Decisions.
- Action items.
- Open questions / follow-ups.

These can be tabs, anchored sections, or a responsive split layout based on existing application patterns.

## Record content

### Header
- Title, date/time, duration if known, participants, source, processing status.
- Explicit DEMO label for illustrative meeting records.

### Overview
- Purpose and executive summary.
- Major topics and outcomes.
- Clear missing-evidence state.

### Transcript
- Timestamped segments.
- Speaker name or safe fallback label.
- Original words preserved.
- Search and navigation to the relevant segment.

### Speaker contributions
- What each person raised or suggested.
- Concerns, questions, and positions.
- Only statements actually attributable to that speaker.

### Decisions
- Confirmed / proposed / unresolved.
- Rationale and alternatives where documented.
- Participants and transcript references.
- Links to related task/requirement/decision only when supported.

### Action items
- Action text.
- Owner only if explicitly assigned.
- Due date only if explicitly stated or subsequently confirmed by a user.
- Status and evidence timestamp.
- Separate assigned actions from suggested follow-ups.

## Role relevance examples

- Product: customer impact, scope, priorities, trade-offs, requirement changes.
- Designer: user findings, design choices, validation feedback, handoff actions.
- Developer: architecture, APIs, implementation decisions, dependencies, technical actions.
- QA: acceptance criteria, test commitments, regressions, unresolved risks.
- Operations: rollout, monitoring, reliability concerns, incident follow-ups.
- Memory: complete chronology, decision lineage, unresolved context.
- All: balanced meeting summary.

## Integrity safeguards

- Preserve original transcript separately from generated summary.
- Unknown speakers remain unknown; never fabricate identities.
- Inferences are labelled; confirmed decisions are distinct from suggestions.
- Link claims to transcript segments and timestamps.
- Keep project-level access checks intact.
- User correction must not silently rewrite the original source transcript.
