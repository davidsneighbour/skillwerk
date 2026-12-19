import type { Dirent } from "node:fs";
import { access, readdir } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { projectRoot } from "./config.ts";
import type { FettleConfig } from "./types.ts";

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** A short collection name for a configured skills directory, for example `clerkwork`. */
export function collectionName(skillsDirectory: string): string {
  const resolved = resolve(skillsDirectory);
  return basename(resolved) === "skills"
    ? basename(dirname(resolved))
    : basename(resolved);
}

/**
 * Finds sibling collections that have a skills directory but are not in
 * fettle.json. This applies only when Fettle sits in a `collections`
 * directory, as in the Skillwerk repository; an installed plugin has no
 * siblings to report.
 */
export async function unlistedCollections(
  config: FettleConfig,
  root = projectRoot,
): Promise<string[]> {
  const parent = dirname(root);
  if (basename(parent) !== "collections") return [];
  let entries: Dirent[];
  try {
    entries = await readdir(parent, { withFileTypes: true });
  } catch {
    return [];
  }
  const configured = new Set(config.collections.map((path) => resolve(path)));
  const missing: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const skills = resolve(parent, entry.name, "skills");
    if ((await exists(skills)) && !configured.has(skills))
      missing.push(entry.name);
  }
  return missing.sort();
}
