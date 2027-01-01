---

title: Install
description: Build the desktop app and the command line from source. There is no signed download yet.
---

Burn is in active development and has no signed release. You build it from the source, which takes a few commands.

## What you need

| For                                   | You need                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The workstation in a browser          | Node 22 and pnpm 9                                                                                  |
| The command line and the agent server | Rust. The repo pins the version, and `rustup` installs it on the first build                        |
| The desktop app                       | All of the above, and on Windows the MSVC build tools and WebView2. Windows 11 already has WebView2 |

## Get the source

```sh
git clone https://github.com/storm-beyndtech/Burn.git
cd Burn
pnpm install
```

## Build it

:::tabs
::tab Desktop app

```sh
pnpm desktop:build
```

The first build takes a few minutes and about 1.2 GB of disk. The app is then at `apps/desktop/src-tauri/target/release/burn-desktop.exe`.

> [!warning] The app isn't signed, so Windows may warn you if you copy it to another computer. It has been run on Windows only. macOS and Linux builds haven't been tested.

::tab Command line

```sh
cargo build --release -p burn-cli -p burn-mcp
```

That makes two programs in `target/release`: `burn`, which reads the chain and checks receipts, and `burn-mcp`, which an AI agent works through. Put that folder on your `PATH`, or run them from there.

```sh
burn --version
burn --help
```

::tab In a browser

```sh
pnpm build
pnpm --filter @burn/web dev
```

Then open `http://localhost:5173`. The browser version opens a made-up case that comes with it. To open your own folder, use the desktop app.
:::

## Next

[Open the example case](/docs/first-case/).
