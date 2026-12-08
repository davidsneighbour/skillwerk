import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeInstallations,
  type Installation,
  installationKey,
  readInstallations,
  saveInstallation,
} from "./installations.ts";

const example: Installation = {
  collection: "clerkwork",
  skill: "",
  assistant: "Codex",
  scope: "project",
  project: "Website",
};

test("empty storage and versioned ledger round trip", () => {
  assert.deepEqual(readInstallations(null), []);
  assert.deepEqual(readInstallations(encodeInstallations([example])), [
    example,
  ]);
});

test("keep distinct assistants, scopes, projects, and individual skill records", () => {
  let records: Installation[] = [];
  for (const record of [
    example,
    { ...example, assistant: "Claude Code" },
    { ...example, scope: "global" as const, project: "" },
    { ...example, project: "Another website" },
    { ...example, skill: "foreman" },
  ])
    records = saveInstallation(records, record);
  assert.equal(records.length, 5);
  assert.deepEqual(readInstallations(encodeInstallations(records)), records);
});

test("re-recording does not duplicate; editing replaces the old identity", () => {
  const initial = saveInstallation([example], example);
  assert.equal(initial.length, 1);
  const edited = { ...example, assistant: "Claude Code" };
  assert.deepEqual(
    saveInstallation(initial, edited, installationKey(example)),
    [edited],
  );
  assert.deepEqual(
    saveInstallation([example, edited], edited, installationKey(example)),
    [edited],
  );
});

test("normalise global scope and trim personal labels", () => {
  assert.deepEqual(
    readInstallations(
      encodeInstallations([
        {
          ...example,
          scope: "global",
          assistant: " Codex ",
          project: "ignored",
        },
      ]),
    ),
    [{ ...example, scope: "global", project: "" }],
  );
});

test("reject corrupt or unknown storage rather than silently replacing it", () => {
  for (const value of [
    "{",
    "null",
    "[]",
    '{"version":2,"entries":[]}',
    encodeInstallations([
      { ...example, scope: "wrong" } as unknown as Installation,
    ]),
    JSON.stringify({ version: 1, entries: [{ ...example, assistant: 3 }] }),
    JSON.stringify({
      version: 1,
      entries: [{ ...example, collection: "../wrong" }],
    }),
  ]) {
    assert.throws(() => readInstallations(value));
  }
});

test("bound ledger size while allowing updates at capacity", () => {
  const full = Array.from({ length: 200 }, (_, n) => ({
    ...example,
    project: `Project ${n}`,
  }));
  assert.throws(
    () => saveInstallation(full, { ...example, project: "One more" }),
    /ledger is full/u,
  );
  assert.equal(saveInstallation(full, full[0] ?? example).length, 200);
});
