import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseSkillFrontmatter } from "./skill-frontmatter";

export const repository = "https://github.com/davidsneighbour/skillwerk";
const root = `${resolve("../collections")}/`;

export const collections = [
  {
    id: "apparatus",
    name: "Apparatus",
    purpose: "Operate the machinery.",
    intro:
      "Practical, tool-driven skills for browsers, diagnostics, media utilities, and other technical machinery.",
    start:
      "Use web-screenshot to capture a web page at a specific viewport and colour scheme. Each skill bundles its own runtime bootstrapper, so installed tools stay outside the consuming repository.",
    router: "web-screenshot",
  },
  {
    id: "clerkwork",
    name: "Clerkwork",
    purpose: "Keep the work moving.",
    intro:
      "Software engineering workflows for dependency maintenance, GitHub issues, project tracking, and repository upkeep.",
    start:
      "Start with /foreman overview to browse the collection, or /foreman onboard check to inspect a repository. Foreman routes jobs to specialist skills and includes focused procedures for CI, delivery, and review.",
    router: "foreman",
  },
  {
    id: "fettle",
    name: "Fettle",
    purpose: "Improve the skills themselves.",
    intro:
      "An engineering system for agent skills. Capture execution evidence, investigate findings, and check improvements through five portable workflows.",
    start:
      "Install the plugin in Claude Code or Codex, then ask for /fettle overview. Inspector checks static structure, Observer analyses execution evidence, Engineer develops proposals from findings, Prover checks behaviour, and Steward reviews collection health.",
    router: "fettle",
    // The skills CLI copies single skill folders, which breaks Fettle's shared files.
    pluginOnly: true,
  },
  {
    id: "gallimaufry",
    name: "Gallimaufry",
    purpose: "Find the useful odd thing.",
    intro:
      "Small, specialised workflows for AI asset maintenance, explanations, source analysis, and other useful work that sits between collections.",
    start:
      "Describe the task to /gallimaufry. It can route requests to explain, distil (a quick extraction or a deep interrogation of a source), bias-check, Astro guidance, Baseline modernisation, and other focused skills.",
    router: "gallimaufry",
  },
  {
    id: "gazetteer",
    name: "Gazetteer",
    purpose: "Make content findable.",
    intro:
      "Search visibility and content discovery: technical and local SEO, metadata, structured data, entities, service areas, internal links, crawlability, and indexing.",
    start:
      "Start with /gazetteer and describe the website or content you want to inspect. Use the focused audit, Lighthouse, structured-data, and LLM visibility skills when you know the job.",
    router: "gazetteer",
  },
  {
    id: "idiolect",
    name: "Idiolect",
    purpose: "Keep your own voice.",
    intro:
      "Personal writing voice, plain language, and controlled writing styles. Capture and apply a person's vocabulary, rhythm, and habits.",
    start:
      "Use /idiolect to choose a workflow, or simple-english for factual text and instructions. Voice samples and stored profiles belong with their owner; they are not shared documentation.",
    router: "idiolect",
  },
  {
    id: "patternbook",
    name: "Patternbook",
    purpose: "Give design a useful structure.",
    intro:
      "Rules for digital design and presentation: typography, colour, composition, interfaces, responsive design, usability, and accessibility.",
    start:
      "Use accessible-design for accessibility rules, visual-design for visual decisions, stylesheet for CSS authoring, and design-md-audit to audit or migrate a DESIGN.md file. The patternbook router is a placeholder; invoke these implemented skills directly.",
    router: "patternbook",
  },
  {
    id: "posthaste",
    name: "Posthaste",
    purpose: "From a link to a considered post.",
    intro:
      "Draft, adapt, review, and publish social media content. Keep the source, your voice, network requirements, and the final approval together.",
    start:
      "Start with /posthaste info to inspect setup, or ask Posthaste to prepare a link. Drafting works before project setup; publishing and credential checks require a configured project.",
    router: "posthaste",
  },
];

export const skillStates = {
  experimental: "Experimental",
  beta: "Beta",
} as const;
export type SkillState = keyof typeof skillStates;
const skillState = (
  value: string | undefined,
  path: string,
): SkillState | undefined => {
  if (value === undefined) return undefined;
  if (Object.hasOwn(skillStates, value)) return value as SkillState;
  throw new Error(`Unknown skill state "${value}": ${path}`);
};

export const skills = collections.flatMap((collection) =>
  readdirSync(`${root}${collection.id}/skills`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const path = `${collection.id}/skills/${entry.name}/SKILL.md`;
      // Only direct, public skill entry points; never recurse into resources or local drafts.
      const text = readFileSync(`${root}${path}`, "utf8");
      const {
        name,
        description,
        version,
        state: rawState,
      } = parseSkillFrontmatter(text, path);
      // A skill without a release state is stable and shows no badge.
      const state = skillState(rawState, path);
      return [
        {
          name,
          description,
          version,
          state,
          collection: collection.id,
          source: `${repository}/blob/main/collections/${path}`,
          href: `/skills/${collection.id}/${name}/`,
        },
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name)),
);

/** A page in a collection handbook, served at `/<collection>/<slug>/`. */
export interface Guide {
  slug: string;
  title: string;
  description: string;
}

/** Collection handbooks: pages in `src/pages/<collection>/`, or for a configuration page without its own text, `src/pages/[collection]/configuration.astro`. */
export const handbooks: Record<
  string,
  { title: string; intro: string; guides: Guide[] }
> = {
  apparatus: {
    title: "Apparatus handbook",
    intro: "Read how to configure Apparatus.",
    guides: [
      {
        slug: "configuration",
        title: "Configuration",
        description: "Set defaults for screenshots.",
      },
    ],
  },
  clerkwork: {
    title: "Clerkwork handbook",
    intro: "Read how to configure Clerkwork.",
    guides: [
      {
        slug: "configuration",
        title: "Configuration",
        description: "Clerkwork has no options at present.",
      },
    ],
  },
  fettle: {
    title: "Fettle handbook",
    intro:
      "Install the plugin, then follow the evidence: capture, findings, proposals, scenarios, and collection health.",
    guides: [
      {
        slug: "getting-started",
        title: "Install Fettle",
        description:
          "Install the plugin in Claude Code or Codex and check that capture works.",
      },
      {
        slug: "workflows",
        title: "Workflows and commands",
        description:
          "Inspect, observe, engineer, prove, and steward skills, and manage findings.",
      },
      {
        slug: "configuration",
        title: "Configuration and privacy",
        description:
          "Choose the audited collections, limit capture, control issue publication, and develop Fettle locally.",
      },
    ],
  },
  gallimaufry: {
    title: "Gallimaufry handbook",
    intro: "Read how to configure Gallimaufry.",
    guides: [
      {
        slug: "configuration",
        title: "Configuration",
        description: "Set defaults for the Baseline scanner.",
      },
    ],
  },
  gazetteer: {
    title: "Gazetteer handbook",
    intro: "Read how to configure Gazetteer.",
    guides: [
      {
        slug: "configuration",
        title: "Configuration",
        description:
          "Set the location of blog posts and the limits of Mastodon posts.",
      },
    ],
  },
  idiolect: {
    title: "Idiolect handbook",
    intro: "Read how to configure Idiolect.",
    guides: [
      {
        slug: "configuration",
        title: "Configuration",
        description: "Idiolect has no options at present.",
      },
    ],
  },
  patternbook: {
    title: "Patternbook handbook",
    intro: "Read how to configure Patternbook.",
    guides: [
      {
        slug: "configuration",
        title: "Configuration",
        description: "Patternbook has no options at present.",
      },
    ],
  },
  posthaste: {
    title: "Posthaste handbook",
    intro:
      "Follow the full workflow, or jump to the part you need. Drafts can be prepared before account setup.",
    guides: [
      {
        slug: "getting-started",
        title: "Set up Posthaste",
        description: "Install the collection and prepare your first project.",
      },
      {
        slug: "configuration",
        title: "Configuration",
        description:
          "Understand defaults, credentials, paths, and project settings.",
      },
      {
        slug: "drafting",
        title: "Draft and review",
        description:
          "Turn a source into drafts that fit your voice and each network.",
      },
      {
        slug: "networks",
        title: "Networks and accounts",
        description:
          "Choose a transport and understand the publishing requirements.",
      },
      {
        slug: "publishing",
        title: "Publish and verify",
        description:
          "Approve the final material, publish, and check the result.",
      },
      {
        slug: "troubleshooting",
        title: "Checks and troubleshooting",
        description:
          "Use info, doctor, and readiness to find the next useful step.",
      },
    ],
  },
};

/**
 * The released version of a collection. Release commits set the collection's
 * package.json version together with the `<collection>/v<version>` tag.
 */
export const releaseVersion = (collection: string): string =>
  (
    JSON.parse(readFileSync(`${root}${collection}/package.json`, "utf8")) as {
      version: string;
    }
  ).version;

/** The release page and plugin archive of a collection's current release. */
export const release = (collection: string) => {
  const version = releaseVersion(collection);
  const tag = `${collection}/v${version}`;
  return {
    version,
    tag,
    page: `${repository}/releases/tag/${tag}`,
    archive: `${repository}/releases/download/${tag}/${collection}.tar.gz`,
  };
};

/** Claude Code commands that add an extracted release archive and install its plugin. */
export const pluginInstall = (collection: string) =>
  `claude plugin marketplace add /path/to/${collection}\nclaude plugin install ${collection}@${collection}`;

/** Claude Code commands that update a plugin after its folder holds a new release. */
export const pluginUpdate = (collection: string) =>
  `claude plugin marketplace update ${collection}\nclaude plugin update ${collection}@${collection}`;

export const navigation = [
  { title: "Welcome to Skillwerk", href: "/" },
  { title: "Install and first steps", href: "/getting-started/" },
  ...collections.flatMap((collection) => [
    { title: collection.name, href: `/collections/${collection.id}/` },
    ...(handbooks[collection.id]?.guides ?? []).map((guide) => ({
      title: guide.title,
      href: `/${collection.id}/${guide.slug}/`,
    })),
  ]),
  { title: "All skills", href: "/skills/" },
];
