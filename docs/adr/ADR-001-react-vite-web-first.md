# ADR-001: React 19 + TypeScript + Vite, web first

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
We need a long-lived, client-only IDE screen that reuses the React read-only preview and attracts contributors.

## Decision
Build `apps/web` as a Vite SPA with React 19 and strict TypeScript. Desktop wraps the same build later (ADR-012).

## Alternatives considered
SolidJS (the fork; no reuse of our React code), Next.js (server rendering buys nothing for one client screen), Svelte (smaller ecosystem for dock, tree and palette).

## Consequences
Fast HMR, simple deploy to Vercel, direct reuse of preview models and components. We give up SSR, which we don't need.
