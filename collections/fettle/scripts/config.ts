import { readFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  bundledSchema,
  type ConfigValues,
  expandHomePath,
  isRecord,
  loadConfigLayers,
  schemaDefaults,
} from "./skillwerk-config.ts";
import type { FettleConfig } from "./types.ts";

export const projectRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** Rename the keys of nested tables. Arrays and values stay as they are. */
function renameKeys(
  values: ConfigValues,
  rename: (key: string) => string,
): ConfigValues {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      rename(key),
      isRecord(value) ? renameKeys(value, rename) : value,
    ]),
  );
}
// The code and the JSON files use camelCase; TOML configuration uses snake_case.
const toCamelCase = (values: ConfigValues) =>
  renameKeys(values, (key) =>
    key.replace(/_([a-z])/gu, (_, letter: string) => letter.toUpperCase()),
  );
const toSnakeCase = (values: ConfigValues) =>
  renameKeys(values, (key) =>
    key.replace(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`),
  );

const schema = bundledSchema();

/** Values used when no configuration sets them, from the schema. */
export const defaults = toCamelCase(schemaDefaults(schema)) as unknown as Omit<
  FettleConfig,
  "version"
>;

async function readJson(path: string): Promise<ConfigValues> {
  const content = await readFile(path, "utf8");
  let values: unknown;
  try {
    values = JSON.parse(content);
  } catch {
    // The message of the parser quotes the content of the file.
    throw new Error(`${path} is not valid JSON`);
  }
  if (!isRecord(values)) throw new Error(`${path} must contain an object`);
  return toSnakeCase(values);
}

/**
 * Loads the Fettle configuration: schema defaults, the fettle.json of the
 * plugin, the global and local Skillwerk configuration, and the file that the
 * FETTLE_CONFIG environment variable names (TOML, or JSON with the keys of
 * fettle.json). FETTLE_CONFIG replaces fettle.json. Relative paths resolve
 * against the directory of the file that sets them.
 *
 * `localFiles: false` skips the files of the current folder. Capture uses it:
 * no local file may change capture, so a broken one must not stop it.
 */
export async function loadConfig({
  localFiles = true,
} = {}): Promise<FettleConfig> {
  const override = process.env.FETTLE_CONFIG
    ? resolve(process.env.FETTLE_CONFIG)
    : undefined;
  const installed = override
    ? {}
    : await readJson(resolve(projectRoot, "fettle.json"));
  const { values, origins } = await loadConfigLayers({
    schema,
    // Only the plugin itself and its tests write fettle.json.
    defaults: mergeTables(schemaDefaults(schema), installed),
    ...(localFiles
      ? {}
      : { paths: { projectSkillwerk: null, projectCollection: null } }),
    ...(override ? { explicitPath: override } : {}),
    ...(override?.endsWith(".json")
      ? { explicitValues: await readJson(override) }
      : {}),
  });
  const config = toCamelCase(values) as unknown as FettleConfig;
  const from = (key: string, path: string) =>
    resolve(
      dirname(origins[key] ?? override ?? resolve(projectRoot, "fettle.json")),
      expandHomePath(path),
    );
  return {
    ...config,
    version: 1,
    collections: config.collections.map((path) => from("collections", path)),
    reportsDirectory: from("reports_directory", config.reportsDirectory),
    scenariosDirectory: from("scenarios_directory", config.scenariosDirectory),
    automaticSkillModification: false,
  };
}

function mergeTables(base: ConfigValues, over: ConfigValues): ConfigValues {
  const merged = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const existing = merged[key];
    merged[key] =
      isRecord(existing) && isRecord(value)
        ? mergeTables(existing, value)
        : value;
  }
  return merged;
}

export function resolveFromRoot(path: string): string {
  return isAbsolute(path) ? path : resolve(projectRoot, path);
}
