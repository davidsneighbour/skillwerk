export const collections = [
  "apparatus",
  "clerkwork",
  "fettle",
  "gallimaufry",
  "gazetteer",
  "idiolect",
  "patternbook",
  "posthaste",
] as const;
export type Collection = (typeof collections)[number];

/**
 * Collections that support only installation as a Claude Code or Codex
 * plugin, not the skills CLI. Their skills may link to files elsewhere in the
 * plugin, because a plugin install contains the whole collection (#8).
 */
export const pluginOnlyCollections: readonly Collection[] = ["fettle"];
export function selectedCollection(
  arguments_: string[],
): Collection | undefined {
  const index = arguments_.indexOf("--collection");
  if (index === -1) return undefined;
  const value = arguments_[index + 1];
  if (!value || !collections.includes(value as Collection))
    throw new Error(`Unknown collection: ${value ?? "missing"}`);
  return value as Collection;
}
