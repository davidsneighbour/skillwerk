#!/usr/bin/env node

/**
 * Move the folder of a published post from `draft/<slug>/` to
 * `posted/<yyyy-mm-dd>-<slug>/` in the Posthaste workspace. All files of the
 * post stay together. It never publishes, overwrites, or deletes anything.
 */
import { lstat, mkdir, readdir, rename } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  expandHomePath,
  loadPosthasteConfig,
} from "../../posthaste-config/resources/config.ts";

export const DRAFT_DIRECTORY = "draft";
export const POSTED_DIRECTORY = "posted";

const SLUG = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/iu;

export interface MoveResult {
  moved: boolean;
  dryRun: boolean;
  /** The draft folder. Absent when the post was moved before. */
  from?: string;
  /** The posted folder. */
  to: string;
}

/** The local calendar date as yyyy-mm-dd. */
export function localDate(now = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function assertDate(value: string): void {
  const date = new Date(`${value}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/u.test(value) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  )
    throw new Error("--date must be a valid date in the form yyyy-mm-dd.");
}

/** The type of the entry, without following a symbolic link. */
async function entryType(
  path: string,
): Promise<"directory" | "other" | undefined> {
  try {
    return (await lstat(path)).isDirectory() ? "directory" : "other";
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

/** Posted folders of this slug, oldest first. */
async function postedFolders(
  directory: string,
  slug: string,
): Promise<string[]> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return entries
      .filter(
        (entry) =>
          entry.isDirectory() &&
          /^\d{4}-\d{2}-\d{2}-/u.test(entry.name) &&
          entry.name.slice(11) === slug,
      )
      .map((entry) => join(directory, entry.name))
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function movePosted(options: {
  workspace: string;
  slug: string;
  date?: string;
  dryRun?: boolean;
}): Promise<MoveResult> {
  const { workspace, slug, dryRun = false } = options;
  const date = options.date ?? localDate();
  if (!SLUG.test(slug))
    throw new Error("--slug must be the name of the draft folder, not a path.");
  assertDate(date);

  const from = join(workspace, DRAFT_DIRECTORY, slug);
  const postedDirectory = join(workspace, POSTED_DIRECTORY);
  const type = await entryType(from);
  if (type === undefined) {
    // A later run for more networks publishes from the posted folder.
    const existing = (await postedFolders(postedDirectory, slug)).at(-1);
    if (existing) return { moved: false, dryRun, to: existing };
    throw new Error(`Draft folder not found: ${from}`);
  }
  if (type !== "directory") throw new Error(`Not a folder: ${from}`);

  const to = join(postedDirectory, `${date}-${slug}`);
  if (await entryType(to))
    throw new Error(`${to} already exists. Nothing was moved.`);
  if (!dryRun) {
    await mkdir(postedDirectory, { recursive: true });
    await rename(from, to);
  }
  return { moved: !dryRun, dryRun, from, to };
}

function printHelp(): void {
  console.log(`
Move the folder of a published post from draft/ to posted/ in the workspace.

Usage:
  node move-posted.ts --slug my-article

Options:
  --slug <slug>     Name of the folder in <workspace>/draft/. Required.
  --date <date>     Date of the first publication, yyyy-mm-dd.
                    Default: today, in local time.
  --config <path>   Explicit Posthaste TOML file, applied above the project
                    config. The file must exist.
  --dry-run         Print the result without moving the folder.
  --help            Show this help.

Output:
  JSON on stdout: { moved, dryRun, from, to }. When the post was moved before,
  "moved" is false and "to" is its posted folder.
`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let slug: string | undefined;
  let date: string | undefined;
  let configPath: string | undefined;
  let dryRun = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = (): string => {
      const value = argv[++index];
      if (!value) throw new Error(`${arg} needs a value.`);
      return value;
    };
    switch (arg) {
      case "--help":
      case "-h":
        printHelp();
        return;
      case "--slug":
        slug = next();
        break;
      case "--date":
        date = next();
        break;
      case "--config":
        configPath = next();
        break;
      case "--dry-run":
        dryRun = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (!slug) throw new Error("Missing required --slug.");

  const config = await loadPosthasteConfig(
    configPath !== undefined ? { explicitConfigPath: configPath } : {},
  );
  const result = await movePosted({
    workspace: resolve(expandHomePath(config.workspace.path)),
    slug,
    ...(date !== undefined ? { date } : {}),
    dryRun,
  });
  console.log(JSON.stringify(result, null, 2));
}

if (import.meta.main)
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
