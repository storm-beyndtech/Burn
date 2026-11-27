# ADR-008: Storybook 10 as the component workshop with local visual regression

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Every component has up to eight states that must be built, reviewed and locked in isolation.

## Decision
Storybook 10 (`@storybook/react-vite`) in `apps/workshop`, with `@storybook/addon-vitest` (stories run as browser tests), `@storybook/addon-a11y`, and `storybook-addon-vis` for committed snapshot baselines. Theme and viewport are globals.

## Alternatives considered
Ladle (lighter and faster, but no equivalent test, a11y and visual stack), Chromatic only (paid and hosted; optional later), Histoire (Vue-first).

## Consequences
States become reviewable and tested in one place. CI runs about 79 components × states × 5 themes. Snapshots are pinned to Linux Chromium in CI to avoid font-rendering noise.
