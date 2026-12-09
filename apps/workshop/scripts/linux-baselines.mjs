// Regenerates the linux screenshot baselines that CI compares against (ADR-008).
// Runs the stories in the Playwright image for the pinned Playwright version on Ubuntu 24.04,
// the same OS as CI's ubuntu-latest, then copies __vis__/linux back over the local folder.
// Baselines of deleted stories are not removed; delete those by hand. Needs Docker.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const directory = (relative) =>
  fileURLToPath(new URL(relative, import.meta.url)).replace(/[\\/]+$/, "");
const workshop = directory("..");
const repo = directory("../../..");
const { devDependencies } = JSON.parse(readFileSync(`${workshop}/package.json`, "utf8"));
const image = `mcr.microsoft.com/playwright:v${devDependencies.playwright}-noble`;

const inContainer = String.raw`
set -euo pipefail
node_major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$node_major" != "22" ]; then
  cd /tmp
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt -o SHASUMS256.txt
  asset=$(grep -o 'node-v22[^ ]*-linux-x64.tar.gz' SHASUMS256.txt)
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$asset" -o "$asset"
  grep " $asset\$" SHASUMS256.txt | sha256sum -c -
  tar -xzf "$asset" -C /opt
  export PATH="/opt/$(basename "$asset" .tar.gz)/bin:$PATH"
fi
mkdir -p /work
tar -C /src --exclude=node_modules --exclude=.git --exclude=.turbo --exclude=.vitest \
  --exclude=./apps/workshop/__vis__ -cf - . | tar -C /work -xf -
cd /work
corepack enable
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install --frozen-lockfile
pnpm --filter @burn/tokens build
cd apps/workshop
pnpm exec vitest run --update
pnpm exec vitest run
mkdir -p /out/linux
cp -r __vis__/linux/. /out/linux/
`;

const result = spawnSync(
  "docker",
  [
    "run",
    "--rm",
    "-v",
    `${repo}:/src:ro`,
    "-v",
    `${workshop}/__vis__:/out`,
    image,
    "bash",
    "-c",
    inContainer,
  ],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
