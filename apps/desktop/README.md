# Burn, the desktop app

The workstation in a window of its own (Tauri 2, [ADR-012](../../docs/adr/ADR-012-tauri.md)), on a case folder of this machine.

```sh
pnpm desktop:dev      # the app over the dev server, which it starts
pnpm desktop:build    # apps/desktop/src-tauri/target/release/burn-desktop.exe
```

- **What it needs on Windows:** WebView2, which Windows 11 has, and the MSVC build tools. The first build takes a few minutes and about 1.2 GB.
- **Opening a case:** the button beside the title, or Ctrl+O. Burn opens the same folder the next time. It reads the folder and never writes to it.
- **What the page may do** is in `src-tauri/capabilities/`; what isn't listed there is refused. The page never learns where the folder is: `src-tauri/src/main.rs` holds it.
- **Licences:** the crate is a Cargo workspace of its own with its own `deny.toml`. Five MPL-2.0 crates come with Tauri, used as published ([ADR-054](../../docs/adr/ADR-054-licences-under-tauri.md)).
- It isn't signed yet (M14).
