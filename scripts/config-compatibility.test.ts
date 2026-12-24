import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { ConfigSchema } from "../config/skillwerk-config.ts";
import { collections } from "./collections.ts";
import { incompatibleChanges, releasedSchema } from "./config-compatibility.ts";

const table = (option: ConfigSchema): ConfigSchema => ({
  type: "object",
  properties: { option },
});

test("a change that keeps every valid file valid is compatible", () => {
  for (const [before, after] of [
    [{ type: "string" }, { type: "string", default: "x", description: "y" }],
    [
      { type: "string", enum: ["a"] },
      { type: "string", enum: ["a", "b"] },
    ],
    [{ type: "string", pattern: "^a$" }, { type: "string" }],
    [
      { type: "integer", minimum: 2, maximum: 3 },
      { type: "integer", minimum: 1, maximum: 4 },
    ],
    [{ type: "string", "x-layers": ["global"] }, { type: "string" }],
  ] as Array<[ConfigSchema, ConfigSchema]>)
    assert.deepEqual(incompatibleChanges(table(before), table(after)), []);
  assert.deepEqual(
    incompatibleChanges(
      { type: "object", properties: {} },
      table({ type: "string" }),
    ),
    [],
  );
});

test("a change that makes a valid file invalid is found", () => {
  assert.deepEqual(
    incompatibleChanges(table({ type: "string" }), { type: "object" }),
    ["option: the option was removed"],
  );
  for (const [before, after, message] of [
    [{ type: "string" }, { type: "integer" }, /type changed/],
    [{ const: 1 }, { const: 2 }, /only valid value/],
    [{ type: "string" }, { type: "string", pattern: "a" }, /pattern/],
    [{ type: "string" }, { type: "string", enum: ["a"] }, /only some values/],
    [{ enum: ["a", "b"] }, { enum: ["a"] }, /removed: b/],
    [{ type: "integer" }, { type: "integer", minimum: 1 }, /minimum/],
    [{ type: "integer" }, { type: "integer", maximum: 1 }, /maximum/],
    [{ type: "array" }, { type: "array", minItems: 1 }, /minItems/],
    [
      { type: "array", items: { type: "string" } },
      { type: "array", items: { type: "string", minLength: 1 } },
      /option\[\]: minLength/,
    ],
    [{}, { "x-layers": ["global"] }, /fewer files/],
    [{ "x-misplaced": "warn" }, {}, /misplaced/],
  ] as Array<[ConfigSchema, ConfigSchema, RegExp]>) {
    const problems = incompatibleChanges(table(before), table(after));
    assert.equal(problems.length, 1, JSON.stringify([before, after]));
    assert.match(problems[0] ?? "", message);
  }
});

test("format v1 accepts every file that a release accepts", () => {
  for (const collection of collections) {
    const file = `config/schemas/v1/${collection}.schema.json`;
    const released = releasedSchema(collection, file);
    // The first release with this format has nothing to compare.
    if (!released) continue;
    assert.deepEqual(
      incompatibleChanges(
        released.schema,
        JSON.parse(readFileSync(file, "utf8")),
      ),
      [],
      `${file} is not compatible with ${released.tag}. Add a new format version instead.`,
    );
  }
});
