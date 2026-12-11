import type { ColorToken } from "@burn/tokens";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeOption } from "./ThemeOption";

// The samples the picker shows: the ground, the panes, the words, the accent and the ember.
const swatches: ColorToken[] = ["surface0", "surface1", "text", "accent", "ember"];

/** Focuses the first row, as the picker does when it opens. */
const focusRow = (canvasElement: HTMLElement) => {
  const row = canvasElement.querySelector<HTMLElement>('[role="option"]');
  if (!row) throw new Error("no row to focus");
  row.focus();
};

const meta = {
  title: "Molecules/ThemeOption",
  component: ThemeOption,
  tags: ["snapshot"],
  args: {
    themeId: "rugburn-light",
    name: "Rugburn Light",
    polarity: "light",
    swatches,
    tabIndex: -1,
  },
  decorators: [
    // A stand-in for the picker's list. The workshop preview gives each built-in theme's
    // colours to its `[data-theme-scope]`, as the picker does in the app.
    (Story) => (
      <div
        role="listbox"
        aria-label="Themes"
        style={{ width: "var(--sidebar-min)", padding: "var(--space-2)" }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ThemeOption>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Another theme at rest: its samples in its own colours. */
export const Default: Story = {};

/** The pointer over it. */
export const Hover: Story = {
  parameters: { hover: '[role="option"]' },
};

/** Keyboard focus as the picker moves through the list. */
export const Focus: Story = {
  play: ({ canvasElement }) => focusRow(canvasElement),
};

/** The theme in use. */
export const Active: Story = {
  args: { themeId: "burn-dark", name: "Burn Dark", polarity: "dark", selected: true },
};

/** The built-in themes as the picker lists them, Burn Dark in use. */
export const AllStates: Story = {
  render: () => (
    <>
      <ThemeOption
        themeId="burn-dark"
        name="Burn Dark"
        polarity="dark"
        swatches={swatches}
        selected
        tabIndex={-1}
      />
      <ThemeOption
        themeId="rugburn-dark"
        name="Rugburn Dark"
        polarity="dark"
        swatches={swatches}
        tabIndex={-1}
      />
      <ThemeOption
        themeId="rugburn-light"
        name="Rugburn Light"
        polarity="light"
        swatches={swatches}
        tabIndex={-1}
      />
    </>
  ),
};
