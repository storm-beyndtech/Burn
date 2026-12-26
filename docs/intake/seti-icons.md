# Intake: Seti file icons

- **Ticket:** BW-07-01 (file icons)
- **Source:** Seti UI by Jesse Weed, https://github.com/jesseweed/seti-ui, at commit
  `1cac4f30f93cc898103c62dde41823a09b0d7b74`. The shapes were read from `seti.woff`, the font
  built from that commit, as the editor's own `theme-seti` extension ships it (MIT).
- **Purpose:** The Explorer shows a file with the icon its reader knows from VS Code and Cursor
  (ADR-047, proposed).
- **Provenance and licence:** MIT, Copyright (c) 2014 Jesse Weed. The notice is in `NOTICE.md`.
- **What comes in:** 25 glyphs of the font, one path each, in
  `packages/icons/src/file-icons/seti.ts`. No code, no font file and no other icon.
- **Permitted changes:** Coordinates are rounded to whole numbers on the 1000-unit square, and the
  glyphs drawn 1200 wide are moved 100 to the left so that they sit in the middle. The shapes are
  otherwise as they were.
- **Colours:** Seti's own, as the values of the `--file-*` tokens in the dark themes. In the light
  theme they are the darker ones the editor uses there, taken further where they missed 3:1.
- **Approval:** Storm asked for the look of Cursor's list, and not Material's, on 2026-12-25.
  ADR-047 is not accepted yet, and this doesn't reach `main` before it is.
