import type { Collection } from "./collections.ts";

/**
 * Folders that receive a copy of the configuration loader and of the schema of
 * their collection. Collections and skills install without the repository, so
 * each skill that reads configuration needs its own copy.
 */
export const configTargets: Partial<Record<Collection, readonly string[]>> = {
  apparatus: ["skills/web-screenshot/scripts"],
  fettle: ["scripts"],
  gallimaufry: ["skills/baseline-modernise/scripts"],
  gazetteer: [
    "skills/blog-draft-materialise/resources",
    "skills/blog-draft-meta-matter/resources",
    "skills/post-into-void/resources",
    "skills/post-session-into-void/resources",
  ],
  posthaste: ["skills/posthaste-config/resources"],
};
