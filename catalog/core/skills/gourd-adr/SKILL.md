---
name: gourd-adr
description: "Use when a decision is architecturally significant: the stack, a new dependency, data store, protocol, hosting or security choice, or reversing an earlier decision. Writes a new ADR; never edits an accepted one."
---

# Record a decision

ADRs in `docs/adr/` are the one place for "why". Everything else describes the present.

1. Decide whether it needs one. Yes if it's hard to reverse, affects more than one part of the system, adds a dependency or service, or changes how data is stored or moves. No for naming, small refactors or anything the plan already covers.
2. Number it: the next free `NNNN` in `docs/adr/`. File: `docs/adr/NNNN-short-title.md`.
3. Fill `.gourd/templates/adr.md`: context, the options you considered, the decision, and the consequences (good and bad). Follow `.gourd/guides/writing.md`; an ADR is read by people long after the decision.
4. Set `status: proposed` and ask the user to accept it. Once they agree, set `status: accepted`.
5. **Never edit an accepted ADR's content.** To change course, write a new ADR with `supersedes: NNNN`, and change only the old one's status line to `status: superseded by MMMM`.
6. Update the architecture docs to the new state and link the ADR.
