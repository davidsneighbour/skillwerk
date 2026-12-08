export const installationStorageKey = "skillwerk.installations.v1";

export interface Installation {
  collection: string;
  /** Empty means the whole collection. */
  skill: string;
  assistant: string;
  scope: "project" | "global";
  project: string;
}

export function installationKey(record: Installation): string {
  return JSON.stringify([
    record.collection,
    record.skill,
    record.assistant,
    record.scope,
    record.project,
  ]);
}

export function readInstallations(value: string | null): Installation[] {
  if (value === null) return [];
  const data: unknown = JSON.parse(value);
  if (
    !data ||
    typeof data !== "object" ||
    !("version" in data) ||
    data.version !== 1 ||
    !("entries" in data) ||
    !Array.isArray(data.entries) ||
    data.entries.length > 200
  )
    throw new Error("Unrecognised installation ledger.");
  const records = data.entries.map((entry: unknown): Installation => {
    if (!entry || typeof entry !== "object")
      throw new Error("Invalid installation record.");
    const row = entry as Record<string, unknown>;
    if (
      typeof row.collection !== "string" ||
      !/^[a-z0-9-]+$/u.test(row.collection) ||
      typeof row.skill !== "string" ||
      !/^[a-z0-9-]*$/u.test(row.skill) ||
      typeof row.assistant !== "string" ||
      !row.assistant.trim() ||
      row.assistant.length > 80 ||
      (row.scope !== "project" && row.scope !== "global") ||
      typeof row.project !== "string" ||
      row.project.length > 120
    )
      throw new Error("Invalid installation record.");
    return {
      collection: row.collection,
      skill: row.skill,
      assistant: row.assistant.trim(),
      scope: row.scope,
      project: row.scope === "project" ? row.project.trim() : "",
    };
  });
  return [
    ...new Map(
      records.map((record) => [installationKey(record), record]),
    ).values(),
  ];
}

/** Replace an edited record and deduplicate an already-recorded installation. */
export function saveInstallation(
  records: Installation[],
  record: Installation,
  editingKey?: string,
): Installation[] {
  const key = installationKey(record);
  const entries = [
    ...records.filter((entry) => {
      const previous = installationKey(entry);
      return previous !== key && previous !== editingKey;
    }),
    record,
  ];
  if (entries.length > 200)
    throw new Error(
      "The ledger is full. Remove a record before adding another.",
    );
  return entries;
}

export function encodeInstallations(entries: Installation[]): string {
  return JSON.stringify({ version: 1, entries });
}
