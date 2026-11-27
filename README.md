# Burn Workstation

Burn Workstation is an IDE-style investigation workstation for Rugburn, built with
React 19, strict TypeScript and Vite in a pnpm/Turborepo workspace. This M1 skeleton
contains only the text-only app, linting, tests, CI and the
[handbook](docs/README.md). The repository is licensed under Apache-2.0.

## Setup

Use Node 22 and pnpm 9; `package.json` pins the exact pnpm version.

```sh
pnpm i
pnpm check
pnpm build
pnpm exec playwright install --with-deps chromium
pnpm e2e
pnpm dev
```

The development app runs at <http://localhost:5173>.
