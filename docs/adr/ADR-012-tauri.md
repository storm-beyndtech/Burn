# ADR-012: Tauri 2 over Electron for desktop

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
A security product should ship a small, permission-scoped desktop app with local folder access.

## Decision
Tauri 2 in `apps/desktop`, wrapping the web build, with fs access through scoped capabilities and the Tauri updater.

## Alternatives considered
Electron (MIT, mature, but 100MB+ and a broad attack surface), a web-only PWA (no reliable local folder access outside Chromium).

## Consequences
Builds of roughly 5–15MB, a capability-based permission model, and a bit of Rust to own. Webviews differ per OS, so e2e also runs in the desktop build.
