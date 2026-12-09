# Intake: self-hosted fonts

- **Ticket:** BW-02-04
- **Sources:** Official Fontsource npm packages, retrieved with `npm pack` after
  approval:
  - `@fontsource/plus-jakarta-sans@5.3.0`, archive
    `https://registry.npmjs.org/@fontsource/plus-jakarta-sans/-/plus-jakarta-sans-5.3.0.tgz`;
    `package/files/plus-jakarta-sans-latin-{400,600}-normal.woff2` and `package/LICENSE`.
    Registry integrity:
    `sha512-9WRw3G74Ve4cyPApAZSXLPY5DiLOZXDn7Q7dIBjFBpA0Pj56ljDItEdy2UUajjJxRuTg2HkMLO5C3K2nAQORWg==`.
  - `@fontsource/ibm-plex-mono@5.3.0`, archive
    `https://registry.npmjs.org/@fontsource/ibm-plex-mono/-/ibm-plex-mono-5.3.0.tgz`;
    `package/files/ibm-plex-mono-latin-{400,600}-normal.woff2` and `package/LICENSE`.
    Registry integrity:
    `sha512-eTgnZjZEGk1QtD3ZstF+Vclo2HLAni8YMy34/DxllwZvyz1lR/1RF/xTiAquOBO7MvqBx8D2Ig2WCPMVfdZu7Q==`.
- **Purpose:** Self-host the two handbook typefaces, latin normal weights 400 and
  600, without adding package dependencies or a runtime font service.
- **Provenance and licence:** Fontsource-distributed upstream font assets, SIL
  Open Font License 1.1, as expressly required by BW-02-04. Preserve each
  package's complete licence/copyright notice; font assets remain OFL, not
  relabelled Apache-2.0. Inspect notices before copying; stop on any mismatch.
- **Destination:** Four unchanged woff2 files under `packages/tokens/fonts/`;
  complete notices at `packages/tokens/fonts/plus-jakarta-sans-LICENSE.txt` and
  `packages/tokens/fonts/ibm-plex-mono-LICENSE.txt`; a hand-written
  `packages/tokens/fonts/fonts.css`; export in `packages/tokens/package.json`;
  attribution entries in `NOTICE.md`. Download/extraction staging stays ignored
  under `node_modules/.cache/`.
- **Permitted changes:** No font transformation, subsetting, renaming of font
  families or licence edits. Select only the specified existing latin files.
  Write local `@font-face` rules with `font-display: swap` and relative URLs.
  Verify archive integrity and byte-identical copied assets/notices; total woff2
  payload must not exceed 120KB.
- **Approval:** Storm approved Fontsource 5.3.0, latin normal 400/600 only,
  unchanged adjacent OFL notices and no new dependencies. Before destination
  copies, record each staged font's SHA-256 below.
- **Changes made:** Recorded the hashes below before copying. Copied only the four
  selected fonts and two complete licences; destination SHA-256 matches staging
  for all six files. Wrote local face declarations, added the CSS export and
  NOTICE attributions. No package dependencies or lockfile changes.
- **Pre-copy SHA-256:** Calculated from the integrity-verified staged archives,
  before creating destination copies:
  - `plus-jakarta-sans-latin-400-normal.woff2` (11,816 bytes):
    `221a4135d06a4b33abbd535e9a0da4e565d19545ddd9267c4e678a916d54d9b6`
  - `plus-jakarta-sans-latin-600-normal.woff2` (12,188 bytes):
    `8872bb5c9111df9bd3162c2394aee6354d782b13408a4dd5bbf65c48207206e6`
  - `ibm-plex-mono-latin-400-normal.woff2` (14,708 bytes):
    `08949f728dc52d528e69b1667d15c89a5686a4ee9a296ff90983985f99c380f7`
  - `ibm-plex-mono-latin-600-normal.woff2` (15,620 bytes):
    `0d1f0b8d0722224e32e9f28261bdc86c79115be73444ae5eceb73976a1bcdf83`
  - Total: 54,332 bytes. Both staged licences inspected: SIL OFL 1.1 with
    upstream copyright notices; preserve all text, including their upstream
    references to other font files.
- **Validation:** All four files have woff2 signatures and match the recorded
  SHA-256 values and staged bytes. Both destination licences match staging
  byte-for-byte. Four face declarations resolve to those files, use the expected
  family/weight and `font-display: swap`; the package export resolves correctly.
  `pnpm check`, `pnpm build` and `pnpm e2e` pass.
- **Definition of Done:** Scope manually audited against BW-02-04 (automated
  scope checker awaits BW-02-12). Local checks pass; CI/PR/preview await an
  authorised push. UI stories/themes, keyboard, reduced motion, case fixtures,
  performance and fluid-view checks are not applicable to this asset-only ticket.
  Existing font/licensing decisions and this approved intake cover documentation;
  no new dependency or decision. Only public font assets and notices are imported.
  Commit uses the required author and ticket subject. No handbook changes.
- **Not brought in:** Other subsets, italics, variable fonts, weights, upstream
  CSS/source code, or npm dependencies.

## BW-02-13: the replay's fonts

- **Ticket:** BW-02-13 (token reconciliation with the replay, ADR-027).
- **Reason:** The replay workstation sets the interface in Geist, IDs and figures
  in Geist Mono, and the case question in Plus Jakarta Sans (rugburn-client
  `app/layout.tsx` at `33d4a49`, loaded through `next/font/google`). IBM Plex
  Mono leaves; Plus Jakarta Sans stays, now only behind `--font-editorial`.
- **Sources:** Official Fontsource npm packages, retrieved with `npm pack`. Both
  repackage the Google Fonts build the replay loads.
  - `@fontsource/geist@5.3.1`, archive
    `https://registry.npmjs.org/@fontsource/geist/-/geist-5.3.1.tgz`;
    `package/files/geist-latin-{400,600}-normal.woff2` and `package/LICENSE`.
    Registry integrity:
    `sha512-6qMzazwZ7/0dEGlaMOdLrTa79YpWIEs/OLQ7OOD2K2dSnAguZj08gcVa6/6rviX7Gp+OLMaUYRpA8xnW37A0+w==`.
  - `@fontsource/geist-mono@5.3.1`, archive
    `https://registry.npmjs.org/@fontsource/geist-mono/-/geist-mono-5.3.1.tgz`;
    `package/files/geist-mono-latin-{400,600}-normal.woff2` and `package/LICENSE`.
    Registry integrity:
    `sha512-Zln23k+Zpo++dJfjTYZ0rJ9fBmWoNBP2b2F60kkeViwTzx1J0EmpEvSMpP4IBrpxJvNTnp3AVCCjgZA4hffS5g==`.
- **Provenance and licence:** Copyright 2024 The Geist Project Authors, SIL Open
  Font License 1.1, as each package's `LICENSE` states. The font assets remain
  OFL, not relabelled Apache-2.0.
- **Destination:** Four unchanged woff2 files and two complete licences
  (`geist-LICENSE.txt`, `geist-mono-LICENSE.txt`) under `packages/tokens/fonts/`;
  face declarations in `fonts.css`; attribution in `NOTICE.md`. The three IBM
  Plex Mono files and its NOTICE entry are removed.
- **Permitted changes:** As for BW-02-04: no transformation, subsetting, renaming
  or licence edits; latin normal 400 and 600 only. The replay uses the variable
  Geist face and weights such as 550; Burn keeps its two weight tokens (400, 600)
  and the static files for them.
- **Approval:** Storm approved the Burn Dark mapping with Geist, Geist Mono and
  Plus Jakarta Sans on 2026-12-09.
- **SHA-256 of the copied files:**
  - `geist-latin-400-normal.woff2` (12,956 bytes):
    `ead637fd0b6b887d829b3ce3f25fdc242b1de0cfb69c0d97987933675d1315ba`
  - `geist-latin-600-normal.woff2` (13,372 bytes):
    `edde7cc4e2719898f981a6d970a756030fff75a8ed36dd6a457a60181b889ebf`
  - `geist-mono-latin-400-normal.woff2` (9,864 bytes):
    `3f98383b122fe015a48536cd4a1cda855a201718923ffe74931a01597107b9b5`
  - `geist-mono-latin-600-normal.woff2` (10,144 bytes):
    `8b111a81bab818cf5393b81149c69d6a1756f3acc3a846decafef01974d12bd3`
  - Total woff2 payload with Plus Jakarta Sans: 70,340 bytes (budget 120KB).
