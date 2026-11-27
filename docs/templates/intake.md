# Intake: <name>

One note per group of files brought into the repo. Write it, and get it approved, before copying anything. Intake notes live in `docs/intake/` and are always allowed on top of a ticket's file list.

- **Ticket:** BW-MM-nn
- **Sources:** exact paths (repo, branch or commit, file)
- **Purpose:** why these files, in one or two lines
- **Provenance and licence:** for each source, one of: OpenCode upstream (MIT, keep header, credit in NOTICE.md) · Burn file under LICENSE-BURN (Apache-2.0) · rugburn-client (Storm's own code, Apache-2.0 on entry) · handbook (Apache-2.0) · unclear (stop and ask Storm). See ADR-024.
- **Destination:** exact paths in this repo
- **Permitted changes:** what may change (imports, test runner, fixture swaps) and what may not
- **Changes made:** filled in after the copy: every change, with the reason. For fixture swaps, list each replaced fixture and each rewritten assertion.
- **Not brought in:** anything you saw and left out on purpose
