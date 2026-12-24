import { spawnSync } from "node:child_process";
import { stat } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { expandHomePath } from "./config.ts";

/** Git state of the Posthaste workspace, as seen from the project root. */
export type WorkspaceGitState =
  | "ignored"
  | "not-ignored"
  | "outside-repository"
  | "no-repository"
  | "git-unavailable";

export interface WorkspaceInspection {
  /** Workspace path for messages: relative inside the project. */
  configuredPath: string;
  /** Absolute workspace path. */
  path: string;
  exists: boolean;
  git: WorkspaceGitState;
  /** Number of workspace files that Git already tracks. */
  trackedFiles: number;
  /** Value of `[workspace].commit`. */
  commitAllowed: boolean;
  /** Problems that need a user decision. Empty when the workspace is safe. */
  problems: string[];
}

export interface InspectWorkspaceOptions {
  cwd?: string;
  configuredPath: string;
  commitAllowed: boolean;
  /** Replaceable for tests. */
  runGit?: (args: string[], cwd: string) => { status: number | null };
  /** Replaceable for tests. */
  listTracked?: (args: string[], cwd: string) => string[];
}

function defaultRunGit(args: string[], cwd: string): { status: number | null } {
  const result = spawnSync("git", args, { cwd, stdio: "ignore" });
  return { status: result.error ? null : result.status };
}

function defaultListTracked(args: string[], cwd: string): string[] {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.error || result.status !== 0) return [];
  return result.stdout.split("\0").filter(Boolean);
}

/**
 * Check that the workspace exists and that Git ignores it. This never writes,
 * stages, or removes anything; it only reports what needs a user decision.
 */
export async function inspectWorkspace(
  options: InspectWorkspaceOptions,
): Promise<WorkspaceInspection> {
  const cwd = options.cwd ?? process.cwd();
  const runGit = options.runGit ?? defaultRunGit;
  const listTracked = options.listTracked ?? defaultListTracked;
  const path = resolve(cwd, expandHomePath(options.configuredPath));
  const exists = await stat(path)
    .then((entry) => entry.isDirectory())
    .catch(() => false);
  const inside = relative(cwd, path);
  const outside = inside.startsWith("..") || isAbsolute(inside);
  const configuredPath = outside ? path : inside || ".";
  const problems: string[] = [];
  let git: WorkspaceGitState;
  let trackedFiles = 0;

  if (outside) {
    git = "outside-repository";
  } else {
    const repository = runGit(["rev-parse", "--is-inside-work-tree"], cwd);

    if (repository.status === null) {
      git = "git-unavailable";
    } else if (repository.status !== 0) {
      git = "no-repository";
    } else {
      // A trailing slash makes Git treat the path as a directory, so a
      // `.posthaste/` rule matches even before the directory exists.
      const ignored = runGit(
        ["check-ignore", "-q", "--", `${inside || "."}/`],
        cwd,
      );
      git = ignored.status === 0 ? "ignored" : "not-ignored";
      trackedFiles = listTracked(
        ["ls-files", "-z", "--", inside || "."],
        cwd,
      ).length;
    }
  }

  if (!exists) {
    problems.push(
      `Workspace ${configuredPath} does not exist. Ask before creating it.`,
    );
  }

  if (!options.commitAllowed && git === "not-ignored") {
    problems.push(
      `Git does not ignore ${configuredPath}/. Drafts and posting records can be committed. Ask whether to add "${configuredPath}/" to .gitignore.`,
    );
  }

  if (!options.commitAllowed && trackedFiles > 0) {
    problems.push(
      `Git already tracks ${trackedFiles} file(s) in ${configuredPath}/. Ask whether to remove them from the index with "git rm -r --cached -- ${configuredPath}", which keeps the local files.`,
    );
  }

  return {
    configuredPath,
    path,
    exists,
    git,
    trackedFiles,
    commitAllowed: options.commitAllowed,
    problems,
  };
}
