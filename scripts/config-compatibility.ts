import { execFileSync } from "node:child_process";
import type { ConfigSchema } from "../config/skillwerk-config.ts";

const allLayers = ["global", "project", "explicit"] as const;

/**
 * List the changes that make a valid configuration file invalid. A format
 * version, such as `v1`, accepts only changes for which this list is empty.
 */
export function incompatibleChanges(
  before: ConfigSchema,
  after: ConfigSchema,
  path = "",
): string[] {
  const at = path || "the file";
  const problems: string[] = [];
  const report = (problem: string) => problems.push(`${at}: ${problem}`);

  if (after.type !== before.type)
    report(`the type changed from ${before.type} to ${after.type}`);
  if (after.const !== undefined && after.const !== before.const)
    report("the only valid value changed");
  if (after.pattern !== undefined && after.pattern !== before.pattern)
    report("the pattern changed");
  if (after.enum) {
    const removed = before.enum?.filter(
      (value) => !after.enum?.includes(value),
    );
    if (!removed) report("only some values are valid now");
    else if (removed.length > 0)
      report(`values were removed: ${removed.join(", ")}`);
  }
  for (const key of ["minimum", "minLength", "minItems"] as const)
    if ((after[key] ?? -Infinity) > (before[key] ?? -Infinity))
      report(`${key} is higher`);
  if ((after.maximum ?? Infinity) < (before.maximum ?? Infinity))
    report("maximum is lower");
  const layers = after["x-layers"] ?? allLayers;
  if ((before["x-layers"] ?? allLayers).some((item) => !layers.includes(item)))
    report("fewer files may set it");
  if (before["x-misplaced"] === "warn" && after["x-misplaced"] !== "warn")
    report("a misplaced option is an error now");

  if (before.items && after.items)
    problems.push(
      ...incompatibleChanges(before.items, after.items, `${path}[]`),
    );
  for (const [key, child] of Object.entries(before.properties ?? {})) {
    const childPath = path ? `${path}.${key}` : key;
    const next = after.properties?.[key];
    if (next) problems.push(...incompatibleChanges(child, next, childPath));
    else problems.push(`${childPath}: the option was removed`);
  }
  return problems;
}

/** The schema in the latest release of a collection that contains it. */
export function releasedSchema(
  collection: string,
  file: string,
): { tag: string; schema: ConfigSchema } | undefined {
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  const [tag] = git(
    "tag",
    "--list",
    `${collection}/v*`,
    "--sort=-version:refname",
  ).split("\n");
  if (!tag || !git("ls-tree", "--name-only", tag, "--", file).trim())
    return undefined;
  return { tag, schema: JSON.parse(git("show", `${tag}:${file}`)) };
}
