const neutralValues = [0, "inherit", "currentColor", "transparent"];
const borderStyles = [...neutralValues, "solid", "dashed", "dotted"];
const borderGrammar =
  "(?:-(?:top|right|bottom|left|block|inline|block-start|block-end|inline-start|inline-end))?(?:-style)?";
const borderProperties = `/^border${borderGrammar}$/`;

export default {
  // Relative ignore globs resolve from this file's folder, so they climb to the repo root first.
  ignoreFiles: [
    "../../**/node_modules/**",
    "../../**/dist/**",
    "../../**/target/**",
    "../../**/coverage/**",
    "../../**/test-results/**",
    "../../**/storybook-static/**",
  ],
  plugins: ["stylelint-declaration-strict-value"],
  rules: {
    "declaration-no-important": true,
    "scale-unlimited/declaration-strict-value": [
      [
        "/color$/",
        "/^background/",
        borderProperties,
        `/^border(?!${borderGrammar}$)/`,
        "fill",
        "stroke",
        "font",
        "font-style",
        "/^font-(?!style$)/",
        "line-height",
        "/^margin/",
        "/^padding/",
        "/gap$/",
        "/radius$/",
        "/shadow$/",
        "transition",
        "transition-property",
        "/^transition-(?!property$)/",
        "z-index",
        "opacity",
        "width",
        "height",
        "/^(?:min|max)-(?:width|height)$/",
        "outline",
        "outline-style",
        "/^outline-(?!style$)/",
      ],
      {
        ignoreVariables: true,
        ignoreFunctions: false,
        // BW-02-03: approved CSS grammar only; never literal design values.
        ignoreValues: {
          "": neutralValues,
          [borderProperties]: borderStyles,
          outline: borderStyles,
          "outline-style": borderStyles,
          font: [...neutralValues, "/"],
          "font-style": [...neutralValues, "italic"],
          transition: [
            ...neutralValues,
            "color",
            "background-color",
            "border-color",
            "opacity",
            "transform",
          ],
          "transition-property": [
            ...neutralValues,
            "color",
            "background-color",
            "border-color",
            "opacity",
            "transform",
          ],
        },
        ignoreAtRules: { "@font-face": ["font-family", "font-weight", "font-display"] },
        disableFix: true,
      },
    ],
  },
};
