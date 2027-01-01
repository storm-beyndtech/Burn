---

title: Help build it
description: Run the project, pick something to do, and know what a change has to pass.
---

## The most useful things

- **Use it on a case and say what went wrong.** That finds more than any test. [Open an issue](https://github.com/storm-beyndtech/Burn/issues).
- **Try to break the evidence.** A receipt that passes when it shouldn't, or a claim shown as stronger than it is, matters more than anything else here. If it could harm people using Burn, [report it privately](/docs/security/#report-a-weakness).
- **Fix something small.** Check the issues first, and say that you are on it.

Never put private case data in an issue. Describe what happened, or make a small case that shows it.

## Run it

```sh
pnpm install
pnpm dev
```

The workstation is then at `http://localhost:5173`. `pnpm workshop` opens every component on its own at `http://localhost:6006`.

## Before you open a pull request

```sh
pnpm check
pnpm e2e
```

For Rust, also:

```sh
cargo fmt --check
cargo clippy --all-targets
cargo test
```

## What a change has to keep to

- One change, one purpose.
- Test data is made up. No real case goes in the repo.
- A new dependency needs a decision record that says why, and a licence on the allowed list.
- Colours, sizes and spaces come from the design tokens.
- Outside code is studied, not copied.

[CONTRIBUTING.md](repo:CONTRIBUTING.md) has all of it.

## Licence

Burn is [Apache-2.0](repo:LICENSE). What you contribute is under the same licence.
