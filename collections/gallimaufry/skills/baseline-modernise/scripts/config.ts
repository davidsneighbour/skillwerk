import { lstat, readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { configPaths, loadConfigLayers } from "./skillwerk-config.ts";
import type { Config } from "./types.ts";

export const forbidden = new Set([
  "scratch",
  ".scratch",
  ".git",
  "node_modules",
  "dist",
  "build",
  ".astro",
  "coverage",
]);
export function within(root: string, path: string): boolean {
  const offset = relative(root, path);
  return (
    offset === "" ||
    (!offset.startsWith(`..${sep}`) && offset !== ".." && !isAbsolute(offset))
  );
}
export function resolveLocal(root: string, path: string): string {
  const result = resolve(root, path);
  if (
    !path ||
    !within(root, result) ||
    relative(root, result)
      .split(sep)
      .some((part) => forbidden.has(part))
  ) {
    throw new Error(
      `Use a path inside the project and outside excluded directories: ${path}. A relative path in a configuration file starts at the folder of that file.`,
    );
  }
  return result;
}
export async function assertNoSymlinks(
  root: string,
  path: string,
): Promise<void> {
  let current = root;
  for (const segment of relative(root, path).split(sep).filter(Boolean)) {
    current = resolve(current, segment);
    try {
      if ((await lstat(current)).isSymbolicLink())
        throw new Error(`Symbolic links are not followed: ${current}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
  }
}
/** Earlier versions read `patternbook.json`. Do not ignore it silently. */
async function assertNoLegacyConfig(root: string): Promise<void> {
  let legacy: unknown;
  try {
    legacy = JSON.parse(
      await readFile(resolve(root, "patternbook.json"), "utf8"),
    );
  } catch {
    // Missing, or not a file that an earlier version could read.
    return;
  }
  if ((legacy as { baseline?: unknown } | null)?.baseline !== undefined)
    throw new Error(
      "patternbook.json is no longer read. Move its baseline settings to the [baseline] table of .gallimaufry.toml, and rename reportDir to report_dir.",
    );
}
export async function loadConfig(
  cwd: string,
  overrides: Partial<Config>,
): Promise<{ root: string; config: Config }> {
  const root = await realpath(cwd);
  const { projectSkillwerk, projectCollection } = configPaths(
    "gallimaufry",
    root,
  );
  for (const path of [projectSkillwerk, projectCollection])
    await assertNoSymlinks(root, path);
  await assertNoLegacyConfig(root);
  const { values } = await loadConfigLayers({
    cwd: root,
    cli: {
      baseline: {
        target: overrides.target,
        mode: overrides.mode,
        paths: overrides.paths,
        exclude: overrides.exclude,
        report_dir: overrides.reportDir,
      },
    },
  });
  // The schema checked every value and set the defaults.
  const { report_dir: reportDir, ...baseline } = values.baseline as Omit<
    Config,
    "reportDir"
  > & { report_dir: string };
  const config: Config = { ...baseline, reportDir };
  for (const path of [...config.paths, ...config.exclude, config.reportDir]) {
    const absolute = resolveLocal(root, path);
    await assertNoSymlinks(root, absolute);
  }
  if (resolveLocal(root, config.reportDir) === root)
    throw new Error("Use a dedicated report directory, not the project root.");
  return { root, config };
}
