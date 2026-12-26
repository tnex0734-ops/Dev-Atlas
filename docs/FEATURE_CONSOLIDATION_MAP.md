# Feature Consolidation Map

This map describes where existing capabilities should be surfaced. It is not permission to delete old route implementations.

| Existing capability | New primary home | Treatment | Preserve access |
|---|---|---|---|
| Multiple role overview dashboards | Home / Projects | Reuse as role-lens content; one shared shell | Top role tabs and All page |
| Project overview / delivery context | Projects | Combine related project-level views | All Capabilities and existing routes |
| Second Brain | Memory | Merge into unified Memory | Legacy route alias/detail links |
| Project Memory Ledger | Memory | Retain decision and history capabilities | Legacy route alias/detail links |
| Decisions Log | Memory | Integrate decision history and supersession | Existing record IDs and links |
| Multiple meeting pages | Memory → Meeting Intelligence | One meeting experience with role-relevant highlights | Old routes map to the unified meeting record/detail |
| Meeting intelligence transcript and summary | Memory → Meeting Intelligence | Shared transcript, speakers, topics, decisions, actions | Source timestamps and original transcript |
| AI Prompt Studio / prompt generator | Contextual Ask | Move actions into relevant pages and global Ask | Retain templates/actions via contextual groups |
| Separate Security Center | Engineering Intelligence | Treat findings as incident/failure records or security-specific incidents | Security filters and legacy route access |
| Separate QA / bug pages | Engineering Intelligence | Connect test failures and bugs to incidents | QA filters and legacy detail routes |
| Incidents / RCA | Engineering Intelligence | Make this the shared incident timeline and learning loop | Existing incident IDs and history |
| Deployment / release readiness | Engineering Intelligence / Projects | Surface evidence and release blockers contextually | Existing release routes remain reachable |
| Multiple integration pages/modals | Sources | One source inventory and sync status | Existing connector configuration flows |
| Analytics / metrics | Home / relevant destination | Show only actionable, evidence-backed insights | Keep useful reports reachable in All Capabilities |
| Full existing All page | All / All Capabilities | Preserve as broad showcase and route catalog | Must remain directly accessible |

## Required behavior

- The All page is not replaced by the new compact navigation.
- Primary navigation gets simpler, but all pages remain accessible.
- Role tabs remain in the header and do not become workspace selectors.
- Consolidation is mostly a navigation and workflow unification, not data deletion.
- Keep old record IDs, deep links, tests, and data references compatible.
