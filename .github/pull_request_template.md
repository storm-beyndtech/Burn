## Ticket ID(s)

## What changed

## How I checked it

## Screenshots

1440px and 390px for UI changes; not applicable to M1.

## Definition of Done

- [ ] 1. Scope: only listed files changed; ticket-scope check green.
- [ ] 2. Checks: `pnpm check` and `pnpm e2e` pass locally and in CI.
- [ ] 3. Workshop: every listed UI state has a story; AllStates snapshots and a11y pass.
- [ ] 4. Themes: UI looks right in the three built-ins; coverage passes.
- [ ] 5. Keyboard: every interaction is keyboard-operable with visible focus.
- [ ] 6. Reduced motion: nothing animates with reduced motion enabled.
- [ ] 7. Fixtures: data views use launch-desk and worst-case fixtures.
- [ ] 8. Perf: applicable paths show no regression over 10%.
- [ ] 9. Docs: component README, inventory and ADRs updated where applicable.
- [ ] 10. Hygiene: no secrets, env files or private case data; no unticketed TODOs,
      console.log, or unexplained disabled lint rules.
- [ ] 11. Commits: Conventional Commits with ticket ID; Victor Nwachukwu
      <84206541+storm-beyndtech@users.noreply.github.com>; no AI labels or trailers.
- [ ] 12. Preview: 1440px/390px UI screenshots, plus the Vercel link once Vercel is set up.
- [ ] 13. Fluid: new views pass every placement, including popout and 390px.

For M1, apply the staged DoD in `docs/11-task-catalog.md`: manually audit scope,
record the handbook intake and local checks, and mark items 3–8, 12 and 13 not
applicable. CI is pending Storm's push; author history is pending Storm's go to
commit.

## Handbook issues
