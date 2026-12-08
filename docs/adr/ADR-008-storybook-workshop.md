# ADR-008: Storybook 10 as the component workshop with local visual regression

- **Status:** accepted, amended 2026-12-08
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Every component has up to eight states that must be built, reviewed and locked in isolation.

## Decision
Storybook 10 (`@storybook/react-vite`) in `apps/workshop`, with `@storybook/addon-vitest` (stories run as browser tests), `@storybook/addon-a11y`, and Vitest's built-in `toMatchScreenshot` for committed snapshot baselines in `apps/workshop/__vis__/`. Theme and viewport are globals.

## Alternatives considered
Ladle (lighter and faster, but no equivalent test, a11y and visual stack), Chromatic only (paid and hosted; optional later), Histoire (Vue-first).

## Consequences
States become reviewable and tested in one place. CI runs every component × states × the three built-in themes. Snapshots are pinned to Linux Chromium in CI to avoid font-rendering noise.

## Amendment (2026-12-08)
`storybook-addon-vis` is replaced by Vitest's built-in screenshot comparison. Every release of the addon, up to 5.0.0, requires Vitest 4, and the repo is on Vitest 5. Vitest has compared screenshots itself since version 4, so the baselines stay committed files with no service and one dependency fewer. A story that passes its play function and a11y check is compared with `__vis__/linux/…` in CI. Baselines for other platforms stay local and untracked. `@vitest/browser-playwright` joins the dependencies as Vitest's Playwright provider (ADR-023).
