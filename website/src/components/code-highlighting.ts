import type { Code } from "astro:components";
import type { ComponentProps } from "astro/types";

type CodeProps = ComponentProps<typeof Code>;
type CodeTheme = Exclude<NonNullable<CodeProps["theme"]>, string>;
type CodeLanguage = Exclude<NonNullable<CodeProps["lang"]>, string>;

/**
 * Parchment syntax theme. Every token colour keeps a contrast ratio of at
 * least 4.5:1 on the code background (`#eae0ca`).
 */
export const parchmentTheme: CodeTheme = {
  name: "skillwerk-parchment",
  type: "light",
  colors: {
    "editor.background": "#eae0ca",
    "editor.foreground": "#3d3024",
  },
  tokenColors: [
    {
      scope: ["comment", "punctuation.definition.comment"],
      settings: { foreground: "#6b5945", fontStyle: "italic" },
    },
    {
      scope: [
        "entity.name.function",
        "support.function",
        "entity.name.command",
        "punctuation.definition.command",
      ],
      settings: { foreground: "#70451f", fontStyle: "bold" },
    },
    {
      scope: ["keyword", "storage", "keyword.operator"],
      settings: { foreground: "#8a3324" },
    },
    {
      scope: ["string", "markup.underline.link"],
      settings: { foreground: "#47592a" },
    },
    {
      scope: ["constant.numeric", "constant.language", "constant.other"],
      settings: { foreground: "#7a4a10" },
    },
    {
      scope: ["variable", "variable.parameter", "variable.other"],
      settings: { foreground: "#73365a" },
    },
    {
      scope: ["entity.name.section", "entity.name.tag"],
      settings: { foreground: "#70451f", fontStyle: "bold" },
    },
    {
      scope: [
        "variable.other.key",
        "support.type.property-name",
        "entity.other.attribute-name",
        "constant.other.option",
      ],
      settings: { foreground: "#2f5257" },
    },
    {
      scope: ["string.unquoted.argument"],
      settings: { foreground: "#3d3024" },
    },
    {
      scope: ["constant.character.escape"],
      settings: { foreground: "#6b5945" },
    },
    {
      scope: ["punctuation", "meta.brace"],
      settings: { foreground: "#5e4c39" },
    },
  ],
};

/**
 * Assistant slash commands, such as `/posthaste-config init project`.
 * Highlights the command name, URLs, numbers, and `[placeholders]`.
 */
export const skillCommand: CodeLanguage = {
  name: "skill-command",
  scopeName: "source.skill-command",
  patterns: [
    {
      match: "^(/)([A-Za-z0-9-]+)",
      captures: {
        1: { name: "punctuation.definition.command.skill-command" },
        2: { name: "entity.name.function.skill-command" },
      },
    },
    { match: "https?://\\S+", name: "string.unquoted.url.skill-command" },
    {
      match: "\\[[^\\]]+\\]",
      name: "variable.other.placeholder.skill-command",
    },
    { match: "\\b\\d+\\b", name: "constant.numeric.skill-command" },
  ],
  repository: {},
};
