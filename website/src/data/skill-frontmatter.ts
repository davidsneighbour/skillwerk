import { parse } from "yaml";

/** Decode public skill metadata, including quoted and multiline YAML strings. */
export function parseSkillFrontmatter(text: string, path: string) {
  const frontmatter = text.match(
    /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u,
  )?.[1];
  if (!frontmatter) throw new Error(`Missing skill frontmatter: ${path}`);
  let data: unknown;
  try {
    data = parse(frontmatter, { maxAliasCount: 0 });
  } catch (cause) {
    throw new Error(`Invalid skill frontmatter: ${path}`, { cause });
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error(`Invalid skill metadata: ${path}`);
  const { name, description, metadata } = data as Record<string, unknown>;
  const details =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : {};
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof description !== "string" ||
    !description.trim() ||
    typeof details.version !== "string" ||
    !/^\d+\.\d+\.\d+$/u.test(details.version)
  )
    throw new Error(`Missing or invalid catalogue metadata: ${path}`);
  if (details.state !== undefined && typeof details.state !== "string")
    throw new Error(`Invalid skill state: ${path}`);
  return {
    name: name.trim(),
    description: description.trim(),
    version: details.version,
    state: details.state,
  };
}
