import type { Decorator, Preview } from "@storybook/react-vite";
import "@burn/tokens/fonts.css";
import "@burn/tokens/tokens.css";
import "./preview.css";

// The tokens package ships one colour set today. BW-02-07 and M3 add the theme files
// and extend this list; each entry names the polarity its colours are built for.
const themes = {
  "rugburn-dark": { title: "Rugburn Dark", polarity: "dark" },
} as const;

type ThemeId = keyof typeof themes;

const withTheme: Decorator = (Story, { globals }) => {
  const id = (globals.theme in themes ? globals.theme : "rugburn-dark") as ThemeId;
  const root = document.documentElement;
  root.dataset.theme = id;
  root.dataset.polarity = themes[id].polarity;
  return (
    <div data-story-root>
      <Story />
    </div>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "Burn theme",
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        dynamicTitle: true,
        items: Object.entries(themes).map(([value, theme]) => ({ value, title: theme.title })),
      },
    },
  },
  initialGlobals: {
    theme: "rugburn-dark",
    viewport: { value: "desktop", isRotated: false },
  },
  parameters: {
    layout: "fullscreen",
    a11y: { test: "error" },
    viewport: {
      options: {
        // Below the bpMobile token (768px), so the mobile arrangement applies.
        mobile: { name: "Mobile", styles: { width: "390px", height: "844px" }, type: "mobile" },
        desktop: { name: "Desktop", styles: { width: "1440px", height: "900px" }, type: "desktop" },
      },
    },
  },
};

export default preview;
