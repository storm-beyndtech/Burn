# Intake: BW-02-03 compiler compatibility

- **Ticket:** BW-02-03, with Storm's explicit approval to expand the root dependency scope.
- **Source:** npm registry package `typescript@6.0.3`; package-manager installation only, no compiler source files copied into tracked repository paths.
- **Purpose:** dependency-cruiser 18.9.0 explicitly excludes TypeScript 7.0's API and skipped the actual TypeScript sources with the M1 compiler pin. Use the newest supported stable 6.x compiler so boundary checks inspect the code rather than returning a misleading empty success.
- **Provenance and licence:** TypeScript, Microsoft, Apache-2.0. The compiler choice is already documented by ADR-001; boundary enforcement is ADR-014.
- **Destination:** Exact root `package.json` pin and `pnpm-lock.yaml`; installed artifacts remain ignored under `node_modules/`.
- **Permitted changes:** Replace TypeScript 7.0.2 with 6.0.3 and refresh the lockfile. Do not change React 19, Node 22 or pnpm 9, add a parser dependency, or weaken any boundary.
- **Approval:** Storm selected “Approve 6.0.3” in the session's compiler-compatibility question before the pin change and installation.
- **Changes made:** Installed exactly 6.0.3 and regenerated the lockfile. `pnpm check`, `pnpm build` and `pnpm e2e` pass: 18 TypeScript sources inspected, seven unit tests and one Chromium smoke test. Fixtures prove skipped/unresolved TypeScript is rejected, including two production CLI failures. No new compiler errors.
- **Not brought in:** No prerelease compiler, compiler-source port, new rendering library or extra parser.
