import { readFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { FettleConfig } from "./types.ts";

export const projectRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
);

// Values used when fettle.json does not set them. Keep them in step with the
// configuration section of the README.
export const defaults = {
  observation: {
    enabled: true,
    rawLogRetentionDays: 7,
    maximumEvents: 10_000,
    maximumEventFileBytes: 5_000_000,
    maximumFieldLength: 2_000,
    redactKeys: ["authorization", "cookie", "password", "secret", "token"],
  },
  detection: {
    repetitionThreshold: 2,
    overheadToolCallThreshold: 30,
    overlapThreshold: 0.5,
  },
  inspection: {
    maximumLines: 500,
    maximumEstimatedTokens: 5_000,
  },
} as const;

/**
 * Reads fettle.json from the Fettle root, or the file that the FETTLE_CONFIG
 * environment variable names. A relative FETTLE_CONFIG path resolves against
 * the current working directory. Relative paths inside the configuration
 * resolve against the directory of the configuration file.
 */
export async function loadConfig(): Promise<FettleConfig> {
  const override = process.env.FETTLE_CONFIG;
  const path = override
    ? resolve(override)
    : resolve(projectRoot, "fettle.json");
  const parsed = JSON.parse(
    await readFile(path, "utf8"),
  ) as Partial<FettleConfig>;
  if (parsed.version !== 1 || parsed.automaticSkillModification !== false) {
    throw new Error("Unsupported or unsafe fettle.json configuration");
  }
  const base = dirname(path);
  const config: FettleConfig = {
    ...parsed,
    version: 1,
    collections: (parsed.collections ?? ["./skills"]).map((entry) =>
      resolve(base, entry),
    ),
    reportsDirectory: resolve(base, parsed.reportsDirectory ?? "reports"),
    scenariosDirectory: resolve(base, parsed.scenariosDirectory ?? "scenarios"),
    observation: {
      ...defaults.observation,
      redactKeys: [...defaults.observation.redactKeys],
      ...parsed.observation,
    },
    detection: { ...defaults.detection, ...parsed.detection },
    inspection: { ...defaults.inspection, ...parsed.inspection },
    github: { publication: "propose", ...parsed.github },
    automaticSkillModification: false,
  };
  const { rawLogRetentionDays } = config.observation;
  if (!Number.isInteger(rawLogRetentionDays) || rawLogRetentionDays < 1) {
    throw new Error(
      "observation.rawLogRetentionDays must be a whole number of 1 or more",
    );
  }
  return config;
}

export function resolveFromRoot(path: string): string {
  return isAbsolute(path) ? path : resolve(projectRoot, path);
}
