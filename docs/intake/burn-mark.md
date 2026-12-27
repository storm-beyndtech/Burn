# Intake: the Burn mark

- **Ticket:** BW-07-33 (Burn at the foot of the bar)
- **Source:** `burn-mark.svg` of Burn's release branch, `packages/app/src/burn/burn-mark.svg` at
  `c586911063d9e7585d7262f65d2f821f1882f55b` (SHA-256
  `4f2dbc9f3cf27031c73f51f6b11d3c5b2a09e94e5ec363ae047d5b92497886d0`), as the replay shows it at the
  foot of its rail.
- **Purpose:** The workstation carries the same moving mark as the replay (ADR-027).
- **Provenance and licence:** Burn's own work, Apache-2.0 (`LICENSE-BURN`), and Apache-2.0 here.
- **What comes in:** The shapes and the seven-second loop, in
  `packages/shell/src/chrome/ActivityBar/{BurnMark.tsx,BurnMark.module.css}`.
- **Approval:** Storm asked for the moving mark as it is on the replay on 2026-12-27.

## Changes made

| Source | Here | Why |
|---|---|---|
| Colours written in the file, light or dark by the computer's setting | The theme's tokens: the shell in the colour of the text, the pipe grey, the horns light in every theme, all a little below full strength | It follows Burn's theme, not the computer's, and does not draw the eye (Storm, 2026-12-27) |
| An image, which kept moving with reduced motion | Drawn in the page, still with reduced motion | `--motion-mark` is 0 there, like every duration |
| A link to the landing | A picture that takes no click | A stray click must not leave an open case |
| On a phone, in the rail | Not shown | The seven views need the bar's whole width |
