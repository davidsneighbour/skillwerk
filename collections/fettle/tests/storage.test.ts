import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { bound } from "../scripts/capture.ts";
import {
  appendEvent,
  pruneEvents,
  readEvents,
  retentionCutoff,
} from "../scripts/storage.ts";
import { testEvent, withReports } from "./helpers.ts";

const now = new Date("2026-10-20T12:00:00.000Z");

async function seed(directory: string, days: string[]): Promise<void> {
  await mkdir(join(directory, "events"), { recursive: true });
  for (const day of days)
    await writeFile(
      join(directory, "events", `${day}.ndjson`),
      `${JSON.stringify(testEvent({ id: day, timestamp: `${day}T00:00:00.000Z` }))}\n`,
    );
}

test("retention removes only event files older than the configured days", async () => {
  await withReports(async (config, directory) => {
    assert.equal(retentionCutoff(config, now), "2026-10-13");
    await seed(directory, [
      "2026-10-01",
      "2026-10-12",
      "2026-10-13",
      "2026-10-20",
    ]);
    await writeFile(join(directory, "events", "notes.txt"), "kept\n");
    assert.deepEqual(await pruneEvents(config, now), [
      "2026-10-01.ndjson",
      "2026-10-12.ndjson",
    ]);
    assert.deepEqual((await readdir(join(directory, "events"))).sort(), [
      "2026-10-13.ndjson",
      "2026-10-20.ndjson",
      "notes.txt",
    ]);
  });
});

test("the first capture of a day prunes expired files", async () => {
  await withReports(async (config, directory) => {
    await seed(directory, ["2026-10-01", "2026-10-19"]);
    await appendEvent(
      config,
      testEvent({ id: "new", timestamp: now.toISOString() }),
      now,
    );
    assert.deepEqual((await readdir(join(directory, "events"))).sort(), [
      "2026-10-19.ndjson",
      "2026-10-20.ndjson",
    ]);
  });
});

test("readEvents skips expired files and incomplete lines", async () => {
  await withReports(async (config, directory) => {
    await seed(directory, ["2026-10-01", "2026-10-19"]);
    await writeFile(
      join(directory, "events", "2026-10-19.ndjson"),
      '{"id":"broken"\n',
      {
        flag: "a",
      },
    );
    const events = await readEvents(config, undefined, now);
    assert.deepEqual(
      events.map((event) => event.id),
      ["2026-10-19"],
    );
  });
});

test("a day file stops growing at the configured size", async () => {
  await withReports(
    async (config, directory) => {
      const results: boolean[] = [];
      for (let index = 0; index < 5; index += 1)
        results.push(
          await appendEvent(
            config,
            testEvent({ id: `e${index}`, timestamp: now.toISOString() }),
            now,
          ),
        );
      const lines = (
        await readFile(join(directory, "events", "2026-10-20.ndjson"), "utf8")
      )
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { kind: string });
      assert.deepEqual(results, [true, true, false, false, false]);
      assert.deepEqual(
        lines.map((line) => line.kind),
        ["tool-failure", "tool-failure", "capture-limit"],
      );
    },
    {
      observation: {
        enabled: true,
        rawLogRetentionDays: 7,
        maximumEvents: 100,
        maximumEventFileBytes: 400,
        maximumFieldLength: 100,
        redactKeys: [],
      },
    },
  );
});

test("bound shortens long strings and deep nesting", () => {
  assert.deepEqual(bound({ text: "abcdef", nested: [1, "xy"] }, 4), {
    text: "abcd…[2 characters removed]",
    nested: [1, "xy"],
  });
  let deep: unknown = "leaf";
  for (let index = 0; index < 10; index += 1) deep = { deep };
  assert.match(JSON.stringify(bound(deep, 10)), /nested too deeply/);
});
