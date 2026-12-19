import type { Dirent } from "node:fs";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { withoutCode } from "./audit.ts";
import { collectionName } from "./collections.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { type RuleId, rules } from "./rules.ts";
import { fingerprint } from "./storage.ts";
import type { Finding } from "./types.ts";

const textExtensions = new Set([
  ".md",
  ".ts",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  ".cjs",
  ".sh",
  ".py",
  ".json",
  ".yaml",
  ".yml",
  ".toml",
  ".txt",
]);
const scriptExtensions = /\.(?:[cm]?[jt]s|sh|py)$/;
const resourceDirectories = new Set([
  "references",
  "resources",
  "assets",
  "examples",
  "templates",
  "instructions",
  "rules",
]);
const stopWords = new Set(
  "a an and any are as at be by for from in into is it its of on or that the this to use used uses using when with without your you not do does via one more such which".split(
    " ",
  ),
);

export interface StewardSkill {
  collection: string;
  directory: string;
  /** `<collection>/<skill-directory>` */
  skill: string;
  name: string;
  description: string;
  files: Map<string, string>;
}

export interface StewardCollection {
  name: string;
  /** The collection root, the parent of its skills directory. */
  root: string;
  skills: StewardSkill[];
  /** Skill directory names listed in skills.sh.json or the Claude marketplace, if either exists. */
  registered?: Set<string>;
  emptyDirectories: string[];
}

export interface StewardProblem {
  rule: RuleId;
  severity: "error" | "warning";
  skill: string;
  message: string;
  evidence: string[];
  causality: Finding["causality"];
}

async function textFiles(
  directory: string,
  base = directory,
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (
      entry.name.startsWith(".") ||
      entry.name === "node_modules" ||
      entry.name === "scratch"
    )
      continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory())
      for (const [key, value] of await textFiles(path, base))
        files.set(key, value);
    else if (textExtensions.has(extname(entry.name)))
      files.set(relative(base, path), await readFile(path, "utf8"));
    else files.set(relative(base, path), "");
  }
  return files;
}

async function registeredSkills(
  root: string,
): Promise<Set<string> | undefined> {
  const names = new Set<string>();
  let found = false;
  const skillsSh = join(root, "skills.sh.json");
  if (existsSync(skillsSh)) {
    found = true;
    const manifest = JSON.parse(await readFile(skillsSh, "utf8")) as {
      groupings?: Array<{ skills?: unknown[] }>;
    };
    for (const grouping of manifest.groupings ?? [])
      for (const skill of grouping.skills ?? [])
        if (typeof skill === "string") names.add(skill);
  }
  const marketplace = join(root, ".claude-plugin", "marketplace.json");
  if (existsSync(marketplace)) {
    found = true;
    const manifest = JSON.parse(await readFile(marketplace, "utf8")) as {
      plugins?: Array<{ skills?: unknown[] }>;
    };
    for (const plugin of manifest.plugins ?? [])
      for (const skill of plugin.skills ?? [])
        if (typeof skill === "string") names.add(basename(skill));
  }
  return found ? names : undefined;
}

/** Reads every configured skills directory into the structure that the Steward checks use. */
export async function loadCollections(
  skillsDirectories: string[],
): Promise<StewardCollection[]> {
  const collections: StewardCollection[] = [];
  for (const skillsDirectory of skillsDirectories) {
    const name = collectionName(skillsDirectory);
    const root = dirname(resolve(skillsDirectory));
    const skills: StewardSkill[] = [];
    const emptyDirectories: string[] = [];
    let entries: Dirent[] = [];
    try {
      entries = await readdir(skillsDirectory, { withFileTypes: true });
    } catch {
      // A missing collection is reported by the steward command itself.
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (
        !entry.isDirectory() ||
        entry.name.startsWith(".") ||
        entry.name === "scratch"
      )
        continue;
      const directory = join(skillsDirectory, entry.name);
      const files = await textFiles(directory);
      const contents = files.get("SKILL.md");
      if (contents === undefined) {
        emptyDirectories.push(entry.name);
        continue;
      }
      const frontmatter = parseFrontmatter(contents);
      skills.push({
        collection: name,
        directory,
        skill: `${name}/${entry.name}`,
        name: frontmatter?.scalars.get("name")?.value ?? entry.name,
        description: frontmatter?.scalars.get("description")?.value ?? "",
        files,
      });
    }
    const registered = await registeredSkills(root);
    collections.push({
      name,
      root,
      skills,
      emptyDirectories,
      ...(registered ? { registered } : {}),
    });
  }
  return collections;
}

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/`[^`]*`/g, " ")
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 2 && !stopWords.has(word))
      .map((word) => word.replace(/(?:ing|es|s)$/, "")),
  );
}

/** Jaccard similarity of the content words of two descriptions, from 0 to 1. */
export function similarity(left: string, right: string): number {
  const a = words(left);
  const b = words(right);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

/** Relative paths that a file refers to: Markdown links, imports, and quoted relative paths. */
function relativeTargets(
  file: string,
  contents: string,
): Array<{ target: string; line: number; runtime: boolean }> {
  const targets: Array<{ target: string; line: number; runtime: boolean }> = [];
  if (file.endsWith(".md")) {
    const prose = withoutCode(contents);
    for (const match of prose.matchAll(/\]\(\s*<?(\.{1,2}\/[^)\s>#]+)/g))
      targets.push({
        target: match[1] ?? "",
        line: lineOf(contents, match.index),
        runtime: false,
      });
  }
  if (scriptExtensions.test(file)) {
    for (const match of contents.matchAll(
      /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+|\bsource\s+|^\s*\.\s+)["']?(\.{1,2}\/[^"'\s)]+)/gm,
    ))
      targets.push({
        target: match[1] ?? "",
        line: lineOf(contents, match.index),
        runtime: true,
      });
  }
  return targets;
}

export function stewardProblems(
  collections: StewardCollection[],
  overlapThreshold = 0.5,
): StewardProblem[] {
  const problems: StewardProblem[] = [];
  const skills = collections.flatMap((collection) => collection.skills);
  const roots = collections.map((collection) => ({
    name: collection.name,
    root: collection.root,
  }));
  const ownerOf = (path: string) =>
    roots.find(
      (item) => path === item.root || path.startsWith(`${item.root}${sep}`),
    )?.name;

  const byName = Map.groupBy(skills, (skill) => skill.name);
  for (const [name, group] of byName) {
    if (group.length < 2) continue;
    for (const skill of group)
      problems.push({
        rule: "FTL21",
        severity: "error",
        skill: skill.skill,
        message: `Skill name "${name}" is also used by ${group
          .filter((item) => item !== skill)
          .map((item) => item.skill)
          .join(", ")}.`,
        evidence: group.map((item) => `${item.skill}/SKILL.md`),
        causality: "established",
      });
  }

  for (const skill of skills) {
    for (const [file, contents] of skill.files) {
      for (const { target, line, runtime } of relativeTargets(file, contents)) {
        const absolute = resolve(skill.directory, dirname(file), target);
        const owner = ownerOf(absolute);
        if (owner && owner !== skill.collection)
          problems.push({
            rule: "FTL22",
            severity: runtime ? "error" : "warning",
            skill: skill.skill,
            message: runtime
              ? `Runtime import from sibling collection ${owner}: ${target}`
              : `Reference into sibling collection ${owner}: ${target}`,
            evidence: [`${skill.skill}/${file}:${line}`],
            causality: "established",
          });
      }
      const prose = file.endsWith(".md") ? withoutCode(contents) : contents;
      for (const match of prose.matchAll(/\bcollections\/([a-z0-9-]+)\//g)) {
        const owner = match[1];
        if (
          owner &&
          owner !== skill.collection &&
          roots.some((item) => item.name === owner)
        )
          problems.push({
            rule: "FTL22",
            severity: "warning",
            skill: skill.skill,
            message: `Repository path into sibling collection ${owner} only works inside Skillwerk.`,
            evidence: [
              `${skill.skill}/${file}:${lineOf(contents, match.index)}`,
            ],
            causality: "established",
          });
      }
    }
  }

  for (let left = 0; left < skills.length; left += 1) {
    for (let right = left + 1; right < skills.length; right += 1) {
      const a = skills[left];
      const b = skills[right];
      if (!a || !b) continue;
      const score = similarity(a.description, b.description);
      if (score < overlapThreshold) continue;
      problems.push({
        rule: "FTL23",
        severity: "warning",
        skill: a.skill,
        message: `Description overlaps with ${b.skill} (similarity ${score.toFixed(2)}); review whether the responsibilities are distinct.`,
        evidence: [`${a.skill}/SKILL.md`, `${b.skill}/SKILL.md`],
        causality: "hypothesis",
      });
    }
  }

  for (const skill of skills) {
    const corpus = [...skill.files.entries()];
    for (const [file] of skill.files) {
      const [top] = file.split(sep);
      if (
        !top ||
        !resourceDirectories.has(top) ||
        /\.test\.[cm]?[jt]s$/.test(file)
      )
        continue;
      const name = basename(file);
      const referenced = corpus.some(
        ([other, contents]) =>
          other !== file &&
          (contents.includes(file) || contents.includes(name)),
      );
      if (!referenced)
        problems.push({
          rule: "FTL24",
          severity: "warning",
          skill: skill.skill,
          message: `Resource is not referenced by any other file of the skill: ${file}`,
          evidence: [`${skill.skill}/${file}`],
          causality: "established",
        });
    }
  }

  for (const collection of collections) {
    for (const skill of collection.skills) {
      const directory = basename(skill.directory);
      if (collection.registered && !collection.registered.has(directory))
        problems.push({
          rule: "FTL25",
          severity: "error",
          skill: skill.skill,
          message:
            "Skill is not listed in the collection's skills.sh.json or Claude marketplace, so installers do not offer it.",
          evidence: [`${skill.skill}/SKILL.md`],
          causality: "established",
        });
      if (
        /^(?:deprecated|obsolete)\b|\b(?:is|are) (?:now )?(?:deprecated|obsolete)\b|\bsuperseded by\b/i.test(
          skill.description,
        )
      )
        problems.push({
          rule: "FTL25",
          severity: "warning",
          skill: skill.skill,
          message:
            "Description marks the skill as deprecated, obsolete, or superseded; plan its removal or replacement.",
          evidence: [`${skill.skill}/SKILL.md`],
          causality: "established",
        });
    }
    for (const directory of collection.emptyDirectories)
      problems.push({
        rule: "FTL25",
        severity: "warning",
        skill: `${collection.name}/${directory}`,
        message:
          "Skill directory has no SKILL.md; remove it or complete the skill.",
        evidence: [`${collection.name}/skills/${directory}`],
        causality: "established",
      });
  }
  return problems;
}

export function stewardFindings(
  problems: StewardProblem[],
  now = new Date(),
): Finding[] {
  const at = now.toISOString();
  return problems.map((problem) => ({
    id: "FTL-0000",
    fingerprint: fingerprint(problem.rule, problem.skill, problem.message),
    rule: problem.rule,
    source: "steward",
    title: rules[problem.rule].title,
    status: "open",
    causality: problem.causality,
    affectedSkill: problem.skill,
    firstSeen: at,
    lastSeen: at,
    occurrences: 1,
    evidence: problem.evidence,
    summary: `${problem.severity === "error" ? "Error" : "Warning"}: ${problem.message}`,
    proposedInvestigation:
      problem.rule === "FTL23"
        ? "Compare the two skills' instructions before recommending consolidation; shared words are a lead, not proof."
        : "Confirm the problem with the owning collection and propose the smallest change that removes it.",
    acceptanceCriteria: [
      `\`fettle steward --all\` no longer reports this problem for ${problem.skill}.`,
    ],
  }));
}
