# ADR-023: Vitest, Testing Library, jsdom and Playwright

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Every ticket ships tests. The test tools were listed in 13-contributing and BRIEF-01 but had no decision record.

## Decision
Vitest for unit and component tests, `@testing-library/react` and `@testing-library/jest-dom` for testing by role, jsdom as the unit-test DOM, and `@playwright/test` (Chromium) for browser tests. Storybook's `addon-vitest` (ADR-008) reuses Vitest from M2.

## Alternatives considered
Jest (slower with Vite, separate transform setup), Cypress (heavier, weaker multi-page support for popout tests).

## Consequences
One test runner shared with Vite and Storybook, and Playwright covers the fluid-layout and popout suites.
