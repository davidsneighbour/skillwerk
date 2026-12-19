import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaults } from "../scripts/config.ts";
import type { FettleConfig, FettleEvent } from "../scripts/types.ts";

export function testConfig(
  overrides: Partial<FettleConfig> = {},
): FettleConfig {
  return {
    version: 1,
    collections: [],
    reportsDirectory: "reports",
    observation: {
      ...defaults.observation,
      maximumEvents: 100,
      redactKeys: ["token", "password"],
    },
    detection: { ...defaults.detection },
    github: { publication: "propose" },
    automaticSkillModification: false,
    ...overrides,
  };
}

export function testEvent(overrides: Partial<FettleEvent> = {}): FettleEvent {
  return {
    id: "event",
    timestamp: new Date().toISOString(),
    host: "test",
    executionId: "run",
    kind: "tool-failure",
    outcome: "failure",
    operation: "command",
    data: {},
    ...overrides,
  };
}

/** Runs a test body with a configuration whose reports go to a new temporary directory. */
export async function withReports(
  body: (config: FettleConfig, directory: string) => Promise<void>,
  overrides: Partial<FettleConfig> = {},
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "fettle-reports-"));
  try {
    await body(
      testConfig({ reportsDirectory: directory, ...overrides }),
      directory,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
