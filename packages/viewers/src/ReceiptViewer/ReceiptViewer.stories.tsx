import type { Receipt } from "@burn/case-model";
import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReceiptEntity, ReceiptViewer } from "./ReceiptViewer";

const open = () => {};
const signature = `5Kq9${"bT3x".repeat(20)}Zt7W`;
const hex = (digit: string) => `sha256:${digit.repeat(64)}`;
const receipt: Receipt = {
  version: 1,
  chain: "solana",
  network: "mainnet-beta",
  method: "getTransaction",
  params: [signature, { commitment: "finalized", encoding: "jsonParsed" }],
  finality: "finalized",
  anchor: { number: "483134776", hash: null },
  fetchedAt: "2026-06-01T00:03:00Z",
  rules: "burn-canonical/1",
  requestKey: hex("1"),
  digest: hex("2"),
  rawDigest: hex("3"),
};
const entities: ReceiptEntity[] = [
  { kind: "tx", id: signature },
  { kind: "wallet", id: "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3", label: "WAL-001" },
  { kind: "token", id: "7XfRsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzcaQm2Q" },
];
const response = `receipts/${"2".repeat(64)}.response.json`;
const detail = "digest: must be sha256: and 64 lowercase hex digits";

const meta = {
  title: "Viewers/ReceiptViewer",
  component: ReceiptViewer,
  tags: ["snapshot"],
  args: { receipt, response, entities, onOpenEntity: open, onOpenFile: open },
  decorators: [
    (Story) => (
      <div style={{ width: "var(--inspector-max)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ReceiptViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { receipt: null } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { receipt: null, error: detail, onRetry: open },
};

export const Loading: Story = {
  args: { receipt: null, loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** A read with no slot that the case knows nothing about, none, and one that couldn't be read. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <ReceiptViewer
        receipt={{ ...receipt, method: "getHealth", params: [], anchor: null }}
        onOpenEntity={open}
        onOpenFile={open}
      />
      <ReceiptViewer receipt={null} onOpenEntity={open} onOpenFile={open} />
      <ReceiptViewer receipt={null} error={detail} onOpenEntity={open} onOpenFile={open} />
    </div>
  ),
};
