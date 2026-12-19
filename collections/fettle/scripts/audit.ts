import type { Dirent } from "node:fs";
import { access, readdir, readFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { collectionName } from "./collections.ts";
import { defaults } from "./config.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { rules } from "./rules.ts";
import { fingerprint } from "./storage.ts";
import type {
  FettleConfig,
  Finding,
  Inspection,
  InspectionProblem,
} from "./types.ts";

const semanticVersion =
  /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const namePattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const legacyKeys = ["id", "type", "title"];
const releaseStates = ["experimental", "beta"];
const scriptPattern =
  /(?:^|[\s`(])(?:node|bash|sh|python3?|deno|bun|tsx)\s+((?:\.{1,2}\/)?[\w./-]+\.(?:[cm]?[jt]s|sh|py))\b/g;

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function skillFiles(root: string): Promise<string[]> {
  if (resolve(root).split(sep).includes("scratch")) return [];
  if (await exists(resolve(root, "SKILL.md")))
    return [resolve(root, "SKILL.md")];
  let entries: Dirent[];
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (
      !entry.isDirectory() ||
      entry.name === "node_modules" ||
      entry.name === "scratch" ||
      entry.name.startsWith(".")
    )
      continue;
    const candidate = resolve(root, entry.name, "SKILL.md");
    if (await exists(candidate)) files.push(candidate);
  }
  return files;
}

/** Blanks code blocks and code spans, keeping line numbers, so examples are not read as links. */
export function withoutCode(source: string): string {
  return source
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, (block) =>
      block.replace(/[^\n]/g, " "),
    )
    .replace(/`[^`\n]*`/g, (span) => " ".repeat(span.length));
}

/** GitHub-style anchors for the headings of a Markdown file. */
export function headingAnchors(source: string): Set<string> {
  const anchors = new Set<string>();
  const counts = new Map<string, number>();
  for (const match of withoutCode(source).matchAll(
    /^#{1,6}\s+(.+?)\s*#*\s*$/gm,
  )) {
    const base = (match[1] ?? "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .replaceAll(" ", "-");
    const count = counts.get(base) ?? 0;
    counts.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  return anchors;
}

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

/** The `<collection>/<skill-directory>` identity of a skill file. */
export function skillIdentity(skillFile: string): string {
  const skillDirectory = dirname(skillFile);
  return `${collectionName(dirname(skillDirectory))}/${basename(skillDirectory)}`;
}

async function inspectSkill(
  path: string,
  limits: FettleConfig["inspection"],
): Promise<Inspection> {
  const contents = await readFile(path, "utf8");
  const skillDirectory = dirname(path);
  const collectionRoot = dirname(dirname(skillDirectory));
  // A plugin-only collection is always installed whole, so references and
  // scripts inside the collection work. It has its own plugin manifest and no
  // skills.sh.json, the manifest of the skills CLI route.
  const pluginOnly =
    (await exists(join(collectionRoot, ".claude-plugin", "plugin.json"))) &&
    !(await exists(join(collectionRoot, "skills.sh.json")));
  const insideCollection = (target: string) =>
    !relative(collectionRoot, target).startsWith("..");
  const problems: InspectionProblem[] = [];
  const add = (
    rule: InspectionProblem["rule"],
    severity: InspectionProblem["severity"],
    message: string,
    line?: number,
  ) =>
    problems.push({
      rule,
      severity,
      message,
      file: "SKILL.md",
      ...(line ? { line } : {}),
    });

  const frontmatter = parseFrontmatter(contents);
  const name = frontmatter?.scalars.get("name")?.value ?? "unknown";
  const description = frontmatter?.scalars.get("description");
  const metadata = frontmatter?.mappings.get("metadata");
  const version = metadata?.get("version");
  if (!frontmatter) add("FTL11", "error", "Missing YAML frontmatter.", 1);
  else {
    if (!namePattern.test(name) || name.length > 64)
      add(
        "FTL11",
        "error",
        "Name is missing, longer than 64 characters, or not lower-case hyphen-case.",
        frontmatter.scalars.get("name")?.line,
      );
    else if (name !== basename(skillDirectory))
      add(
        "FTL11",
        "error",
        `Name "${name}" does not match the skill directory "${basename(skillDirectory)}".`,
        frontmatter.scalars.get("name")?.line,
      );
    if (!description?.value)
      add("FTL11", "error", "Description is missing.", 1);
    else if (description.value.length > 1024)
      add(
        "FTL11",
        "error",
        "Description is longer than 1024 characters.",
        description.line,
      );
    for (const key of legacyKeys.filter((item) =>
      frontmatter.keys.includes(item),
    ))
      add(
        "FTL11",
        "error",
        `Legacy frontmatter field "${key}" is not allowed.`,
      );
    if (!metadata) add("FTL12", "error", "metadata.version is missing.");
    else if (!version) add("FTL12", "error", "metadata.version is missing.");
    else {
      if (!semanticVersion.test(version.value))
        add(
          "FTL12",
          "error",
          `metadata.version "${version.value}" is not a Semantic Versioning version.`,
          version.line,
        );
      if (!version.quoted)
        add("FTL12", "error", "metadata.version must be quoted.", version.line);
    }
    const state = metadata?.get("state");
    if (state && !releaseStates.includes(state.value))
      add(
        "FTL11",
        "error",
        `metadata.state "${state.value}" must be one of ${releaseStates.join(", ")}.`,
        state.line,
      );
  }

  const placeholder = /\[TODO(?::[^\]]*)?\]/i.exec(contents);
  if (placeholder)
    add(
      "FTL17",
      "error",
      "Contains an unfinished TODO placeholder.",
      lineOf(contents, placeholder.index),
    );

  const lineCount = contents.split("\n").length;
  const estimatedTokens = Math.ceil(contents.length / 4);
  if (lineCount > limits.maximumLines)
    add(
      "FTL16",
      "warning",
      `SKILL.md has ${lineCount} lines, above ${limits.maximumLines}; consider progressive disclosure.`,
    );
  if (estimatedTokens > limits.maximumEstimatedTokens)
    add(
      "FTL16",
      "warning",
      `SKILL.md is about ${estimatedTokens} tokens, above ${limits.maximumEstimatedTokens}; consider progressive disclosure.`,
    );

  const prose = withoutCode(contents);
  const ownAnchors = headingAnchors(contents);
  const references: string[] = [];
  for (const match of prose.matchAll(
    /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g,
  )) {
    const link = match[1] ?? "";
    if (!link || /^[a-z][a-z0-9+.-]*:/i.test(link) || link.startsWith("/"))
      continue;
    references.push(link);
    const line = lineOf(contents, match.index);
    const [file = "", anchor] = decodeURIComponent(link).split("#");
    if (file === "") {
      if (anchor && !ownAnchors.has(anchor))
        add("FTL13", "error", `Dead anchor: ${link}`, line);
      continue;
    }
    const target = resolve(skillDirectory, file);
    if (!(await exists(target))) {
      add("FTL13", "error", `Dead relative reference: ${link}`, line);
      continue;
    }
    if (
      relative(skillDirectory, target).startsWith("..") &&
      !(pluginOnly && insideCollection(target))
    ) {
      const sibling =
        dirname(dirname(target)) === dirname(skillDirectory) &&
        basename(target) === "SKILL.md";
      add(
        "FTL14",
        "warning",
        sibling
          ? `Reference to a sibling skill works only when that skill is installed too: ${link}`
          : `Reference leaves the skill directory, so a skill-only installation cannot follow it: ${link}`,
        line,
      );
    }
    if (anchor && target.endsWith(".md")) {
      const anchors = headingAnchors(await readFile(target, "utf8"));
      if (!anchors.has(anchor))
        add("FTL13", "error", `Dead anchor: ${link}`, line);
    }
  }

  const scripts = new Set<string>();
  for (const match of contents.matchAll(scriptPattern)) {
    const script = match[1] ?? "";
    if (scripts.has(script)) continue;
    scripts.add(script);
    const line = lineOf(contents, match.index);
    if (await exists(resolve(skillDirectory, script))) continue;
    if (await exists(resolve(collectionRoot, script))) {
      if (pluginOnly) continue;
      add(
        "FTL14",
        "warning",
        `Script exists only at the collection root, not in the skill: ${script}`,
        line,
      );
    } else
      add(
        "FTL15",
        "warning",
        `Referenced script not found in the skill or its collection: ${script}`,
        line,
      );
  }

  return {
    path,
    name,
    skill: skillIdentity(path),
    ...(version ? { version: version.value } : {}),
    valid: !problems.some((problem) => problem.severity === "error"),
    issues: problems.map((problem) => problem.message),
    problems,
    references,
    lineCount,
    estimatedTokens,
  };
}

export async function inspectSkills(
  root: string,
  limits: FettleConfig["inspection"] = defaults.inspection,
): Promise<Inspection[]> {
  const results: Inspection[] = [];
  for (const path of await skillFiles(root))
    results.push(await inspectSkill(path, limits));
  return results;
}

/** Turns inspection problems into findings in the shared format. */
export function inspectionFindings(
  inspections: Inspection[],
  now = new Date(),
): Finding[] {
  const at = now.toISOString();
  return inspections.flatMap((inspection) =>
    inspection.problems.map((problem): Finding => {
      const location = `${inspection.skill}/${problem.file}${problem.line ? `:${problem.line}` : ""}`;
      return {
        id: "FTL-0000",
        fingerprint: fingerprint(
          problem.rule,
          inspection.skill,
          problem.message,
        ),
        rule: problem.rule,
        source: "inspector",
        title: rules[problem.rule].title,
        status: "open",
        causality: "established",
        affectedSkill: inspection.skill,
        firstSeen: at,
        lastSeen: at,
        occurrences: 1,
        evidence: [location],
        summary: `${problem.severity === "error" ? "Error" : "Warning"}: ${problem.message}`,
        proposedInvestigation:
          problem.severity === "error"
            ? "Correct the skill file and run the inspection again."
            : "Decide whether the warning is acceptable for this skill; record the decision when it is.",
        acceptanceCriteria: [
          `\`fettle inspect\` no longer reports this problem for ${inspection.skill}.`,
        ],
      };
    }),
  );
}
