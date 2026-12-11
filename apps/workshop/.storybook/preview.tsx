import { applyTheme, builtinThemes, defaultThemes } from "@burn/themes";
import type { Decorator, Preview } from "@storybook/react-vite";
import "@burn/tokens/fonts.css";
import "@burn/tokens/tokens.css";
import "./preview.css";

// Every built-in theme's colours under `[data-theme-scope=<id>]`, so a part that samples another
// theme (ThemeOption's swatch strip) shows it whatever theme the story renders in. The theme
// picker does the same in the app.
const scopes = document.createElement("style");
scopes.dataset.themeScopes = "";
scopes.textContent = builtinThemes
  .map((theme) => {
    const colors = Object.entries(theme.colors).map(([token, value]) => `--${token}: ${value};`);
    return `[data-theme-scope="${theme.id}"] { ${colors.join(" ")} }`;
  })
  .join(" ");
document.head.append(scopes);

// The toolbar lists the built-in themes (07-themes). A story renders in the chosen one through
// the same loader the app uses; vitest.setup.ts captures each snapshot story in all of them.
const withTheme: Decorator = (Story, { globals }) => {
  const theme =
    builtinThemes.find((item) => item.id === globals.theme) ??
    builtinThemes.find((item) => item.id === defaultThemes.dark);
  if (theme) applyTheme(theme, document.documentElement);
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
        items: builtinThemes.map((theme) => ({ value: theme.id, title: theme.name })),
      },
    },
  },
  initialGlobals: {
    theme: defaultThemes.dark,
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
