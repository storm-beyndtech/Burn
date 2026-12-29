# Burn, the desktop app

The web build in a window of its own (Tauri 2, [ADR-012](../../docs/adr/ADR-012-tauri.md)).

```sh
pnpm desktop:dev      # the app over the dev server, which it starts
pnpm desktop:build    # apps/desktop/src-tauri/target/release/burn-desktop.exe
```

- **What it needs on Windows:** WebView2, which Windows 11 has, and the MSVC build tools. The first build takes a few minutes and about 1.2 GB.
- **What the page may do** is in `src-tauri/capabilities/`. What isn't listed there is refused.
- **Licences:** the crate is a Cargo workspace of its own with its own `deny.toml`. Five MPL-2.0 crates come with Tauri, used as published ([ADR-050](../../docs/adr/ADR-050-licences-under-tauri.md)).
- It isn't signed yet (M14).
