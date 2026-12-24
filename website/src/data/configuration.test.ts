import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import {
  configuration,
  configurationTables,
  inlineCode,
} from "./configuration.ts";

test("list tables with values, defaults, files, and overrides", () => {
  assert.deepEqual(
    configurationTables({
      type: "object",
      properties: {
        version: { const: 1, default: 1, description: "Format." },
        shots: {
          type: "object",
          description: "Shots.",
          "x-layers": ["global", "explicit"],
          properties: {
            width: {
              type: "integer",
              minimum: 1,
              "x-default": "the screen",
              "x-override": "`--width`",
            },
          },
        },
      },
    }),
    [
      {
        name: "",
        options: [
          {
            key: "version",
            values: "1",
            default: "`1`",
            description: "Format.",
          },
        ],
      },
      {
        name: "shots",
        description: "Shots.",
        options: [
          {
            key: "width",
            values: "a whole number of 1 or more",
            default: "the screen",
            description: "",
            files: "global or explicit",
            override: "`--width`",
          },
        ],
      },
    ],
  );
});

test("every collection has a schema with described options", () => {
  for (const collection of readdirSync("../collections")) {
    const { tables, schemaUrl } = configuration(collection);
    assert.match(
      schemaUrl,
      new RegExp(`/schemas/v1/${collection}\\.schema\\.json$`),
    );
    for (const table of tables)
      for (const option of table.options)
        assert.ok(
          option.description,
          `${collection} ${table.name}.${option.key}`,
        );
  }
});

test("split text at backticks", () => {
  assert.deepEqual(inlineCode("Use `--to`."), [
    { part: "Use ", code: false },
    { part: "--to", code: true },
    { part: ".", code: false },
  ]);
});
