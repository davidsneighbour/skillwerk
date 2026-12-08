import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeInstallations,
  type Installation,
  InstallationConflictError,
  installationKey,
  readInstallationDraft,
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

test("an unrelated tab update preserves the edit and the unrelated record", () => {
  const unrelated = {
    ...example,
    collection: "posthaste",
    assistant: "Cursor",
  };
  const draft = { ...example, project: "Renamed website" };
  const result = saveInstallation(
    [example, unrelated],
    draft,
    installationKey(example),
  );
  assert.deepEqual(result, [unrelated, draft]);
});

test("a vanished edit target cannot silently become an addition or overwrite another record", () => {
  const draft = { ...example, project: "New label" };
  assert.throws(
    () => saveInstallation([], draft, installationKey(example)),
    InstallationConflictError,
  );
  assert.throws(
    () => saveInstallation([draft], draft, installationKey(example)),
    InstallationConflictError,
  );
  // Creating a new record requires explicitly leaving edit mode.
  assert.deepEqual(saveInstallation([], draft), [draft]);
});

test("tab-local drafts retain original identity and allow incomplete input", () => {
  const value = { ...example, assistant: "", project: "Unfinished note" };
  const encoded = JSON.stringify({
    version: 1,
    value,
    baseline: example,
    editingKey: installationKey(example),
  });
  assert.deepEqual(readInstallationDraft(encoded), {
    value,
    baseline: example,
    editingKey: installationKey(example),
  });
  assert.equal(readInstallationDraft(null), null);
});

test("reject corrupt drafts and identities that do not match the original record", () => {
  for (const value of [
    "{",
    "[]",
    "null",
    JSON.stringify({ version: 2, value: example, baseline: example }),
    JSON.stringify({
      version: 1,
      value: example,
      baseline: example,
      editingKey: "another record",
    }),
    JSON.stringify({
      version: 1,
      value: { ...example, project: 3 },
      baseline: example,
    }),
  ])
    assert.throws(() => readInstallationDraft(value));
});

test("undo restores a removed note without losing later records or duplicating it", () => {
  const later = { ...example, assistant: "Claude Code" };
  const restored = saveInstallation([later], example);
  assert.deepEqual(restored, [later, example]);
  assert.deepEqual(saveInstallation(restored, example), [later, example]);
});
