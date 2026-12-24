import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { providerFor } from "../collections/posthaste/skills/refresh-token/scripts/providers/index.ts";
import {
  COLLECTIONS,
  type ConfigFileName,
  type ConfigSchema,
  configPaths,
  expandHomePath,
  type LoadConfigOptions,
  loadConfigLayers,
  schemaDefaults,
  validateConfig,
} from "../config/skillwerk-config.ts";
import { collections } from "./collections.ts";

const readSchema = (name: string) =>
  JSON.parse(
    readFileSync(
      join("config", "schemas", "v1", `${name}.schema.json`),
      "utf8",
    ),
  ) as ConfigSchema;
const schemas = new Map(collections.map((name) => [name, readSchema(name)]));

/** Load a layered configuration from files in a new temporary folder. */
async function load(
  collection: (typeof collections)[number],
  files: Partial<Record<ConfigFileName | "explicit", string>>,
  options: LoadConfigOptions = {},
) {
  const root = mkdtempSync(join(tmpdir(), "skillwerk-config-"));
  const paths: Record<ConfigFileName, string> = {
    globalSkillwerk: join(root, "home", "skillwerk.toml"),
    globalCollection: join(root, "home", "collection.toml"),
    projectSkillwerk: join(root, "project", ".skillwerk.toml"),
    projectCollection: join(root, "project", ".collection.toml"),
  };
  const explicit = join(root, "explicit.toml");
  for (const [name, content] of Object.entries(files)) {
    const path = name === "explicit" ? explicit : paths[name as ConfigFileName];
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return loadConfigLayers({
    cwd: root,
    schema: schemas.get(collection),
    paths,
    ...(files.explicit === undefined ? {} : { explicitPath: explicit }),
    ...options,
  });
}

test("each layer overrides the layers below it", async () => {
  const width = (value: number) => `web_screenshot = { width = ${value} }\n`;
  const shared = (value: number) =>
    `[apparatus.web_screenshot]\nwidth = ${value}\n`;
  const files: Parameters<typeof load>[1] = {};
  const options: LoadConfigOptions = {};
  const steps: Array<[number, () => void]> = [
    [1200, () => undefined],
    [1, () => (files.globalSkillwerk = shared(1))],
    [2, () => (files.globalCollection = width(2))],
    [3, () => (files.projectSkillwerk = shared(3))],
    [4, () => (files.projectCollection = width(4))],
    [5, () => (files.explicit = width(5))],
    [6, () => (options.environment = { web_screenshot: { width: 6 } })],
    [7, () => (options.cli = { web_screenshot: { width: 7 } })],
  ];
  const sources: Array<string | undefined> = [];
  for (const [expected, addLayer] of steps) {
    addLayer();
    const loaded = await load("apparatus", files, options);
    const table = loaded.values.web_screenshot as Record<string, unknown>;
    assert.equal(table.width, expected);
    // Tables merge: other values keep their defaults.
    assert.equal(table.format, "webp");
    sources.push(loaded.provenance["web_screenshot.width"]);
  }
  assert.deepEqual(sources, [
    "default",
    "global",
    "global",
    "project",
    "project",
    "explicit",
    "environment",
    "cli",
  ]);
});

test("arrays replace earlier arrays", async () => {
  const loaded = await load("gallimaufry", {
    globalCollection: '[baseline]\npaths = ["a", "b"]\n',
    projectCollection: '[baseline]\npaths = ["c"]\n',
  });
  const { paths } = loaded.values.baseline as { paths: string[] };
  assert.deepEqual(
    paths.map((path) => basename(path)),
    ["c"],
  );
});

test("a relative path starts where it was written", async () => {
  const table = (path: string) => `[web_screenshot]\noutput_dir = "${path}"\n`;
  const shared = (path: string) =>
    `[apparatus.web_screenshot]\noutput_dir = "${path}"\n`;
  const cli = { web_screenshot: { output_dir: "./out" } };
  const cases: Array<[Parameters<typeof load>[1], LoadConfigOptions, string]> =
    [
      [{}, {}, "screenshots"],
      [{}, { defaultsBase: "/base" }, "/base/screenshots"],
      [{ globalSkillwerk: shared("./out") }, {}, "home/out"],
      [{ globalCollection: table("out") }, {}, "home/out"],
      [{ projectSkillwerk: shared("../out") }, {}, "out"],
      [{ projectCollection: table("./out") }, {}, "project/out"],
      [{ explicit: table("./out") }, {}, "out"],
      [{ projectCollection: table("a") }, { environment: cli }, "out"],
      [{ projectCollection: table("a") }, { cli }, "out"],
      [{ globalCollection: table("/some/path") }, {}, "/some/path"],
      [{ projectCollection: table("~/.some/path") }, {}, "~/.some/path"],
    ];
  for (const [files, options, expected] of cases) {
    const loaded = await load("apparatus", files, options);
    const root = dirname(dirname(loaded.files[2]?.path ?? ""));
    assert.equal(
      (loaded.values.web_screenshot as { output_dir: string }).output_dir,
      resolve(root, expandHomePath(expected)),
      JSON.stringify([files, options]),
    );
  }
});

test("every option that takes a path is marked as a path", () => {
  const unmarked: string[] = [];
  const visit = (schema: ConfigSchema, name: string) => {
    if (schema.type === "string" && !schema["x-path"]) {
      if (/(?:^|_)(?:dir|directory|path|root|dotenv|log|file)$/u.test(name))
        unmarked.push(name);
    }
    if (schema.items) visit(schema.items, name);
    for (const [key, child] of Object.entries(schema.properties ?? {}))
      visit(child, key);
  };
  for (const schema of schemas.values()) visit(schema, "");
  assert.deepEqual(unmarked, []);
});

test("a Skillwerk file may configure other collections", async () => {
  const loaded = await load("apparatus", {
    projectSkillwerk: "version = 1\n[posthaste.workspace]\ncommit = true\n",
  });
  assert.equal(loaded.files[2]?.present, true);
  assert.equal(loaded.files[2]?.used, false);
  assert.equal("posthaste" in loaded.values, false);
});

test("invalid files stop with the file and key, never the value", async () => {
  for (const [files, message] of [
    [{ projectSkillwerk: "[web_screenshot]\n" }, /web_screenshot: unknown key/],
    [{ projectSkillwerk: "apparatus = 1\n" }, /apparatus: expected a table/],
    [{ projectSkillwerk: "version = 2\n" }, /version: expected 1/],
    [{ projectCollection: "version = 2\n" }, /version: expected 1/],
    [{ projectCollection: "[apparatus]\n" }, /apparatus: unknown key/],
    [
      { globalSkillwerk: "[apparatus.web_screenshot]\ncolour = 1\n" },
      /apparatus\.web_screenshot\.colour: unknown key/,
    ],
    [
      { projectCollection: "[web_screenshot]\nwidth = 1.5\n" },
      /web_screenshot\.width: expected a whole number of 1 or more/,
    ],
    [
      { projectCollection: '[web_screenshot]\napi_token = "do-not-show"\n' },
      /Never store credentials/,
    ],
    [{ projectCollection: "[web" }, /Malformed Apparatus TOML/],
    [
      { projectCollection: "version = 1\nnote = do-not-show\n" },
      /Malformed Apparatus TOML config at .*: invalid TOML at line 2, column \d+$/,
    ],
    [
      { projectCollection: "[__proto__.web_screenshot]\nwidth = 1\n" },
      /is not allowed/,
    ],
  ] as const) {
    await assert.rejects(load("apparatus", files), (error: Error) => {
      assert.match(error.message, message);
      assert.match(error.message, /\.toml/);
      assert.doesNotMatch(error.message, /do-not-show/);
      return true;
    });
  }
  await assert.rejects(
    load("apparatus", {}, { cli: { web_screenshot: { width: 0 } } }),
    /the command line/,
  );
  await assert.rejects(
    load("apparatus", {}, { explicitPath: "missing.toml" }),
    /not found/,
  );
});

test("only trusted files set restricted keys", async () => {
  const hook = 'after_event = ["program"]\n';
  const ignored = await load("posthaste", {
    projectSkillwerk: `[posthaste.hooks]\n${hook}`,
  });
  assert.equal(ignored.values.hooks, undefined);
  assert.match(ignored.warnings[0] ?? "", /hooks in .+ is ignored/);
  const trusted = await load("posthaste", {
    globalSkillwerk: `[posthaste.hooks]\n${hook}`,
  });
  assert.deepEqual(trusted.values.hooks, { after_event: ["program"] });
  await assert.rejects(
    load("posthaste", {
      projectSkillwerk: '[posthaste.browser]\nlauncher = ["x", "{url}"]\n',
    }),
    /browser\.launcher in .+ is not allowed/,
  );
});

test("standard paths use the home folder and the current folder only", () => {
  const paths = configPaths("fettle", "/work/project");
  assert.match(paths.globalSkillwerk, /\/\.config\/skillwerk\/config\.toml$/);
  assert.match(paths.globalCollection, /\/\.config\/fettle\/config\.toml$/);
  assert.equal(paths.projectSkillwerk, "/work/project/.skillwerk.toml");
  assert.equal(paths.projectCollection, "/work/project/.fettle.toml");
});

const keywords = new Set([
  "$schema",
  "$id",
  "title",
  "description",
  "type",
  "const",
  "enum",
  "pattern",
  "minLength",
  "minimum",
  "maximum",
  "minItems",
  "items",
  "properties",
  "additionalProperties",
  "default",
  "x-path",
  "x-collection",
  "x-expected",
  "x-default",
  "x-override",
  "x-layers",
  "x-reason",
  "x-misplaced",
]);

function checkSchema(schema: ConfigSchema, path: string): void {
  for (const keyword of Object.keys(schema))
    assert.ok(keywords.has(keyword), `${path}: unsupported keyword ${keyword}`);
  if (schema.type === "object")
    assert.equal(schema.additionalProperties, false, `${path} must be strict`);
  if (schema.default !== undefined)
    assert.deepEqual(validateConfig(schema, schema.default, path), []);
  if (schema.items) checkSchema(schema.items, `${path}[]`);
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    const childPath = `${path}.${key}`;
    assert.match(key, /^[a-z][a-z0-9_]*$/, `${childPath} must be snake_case`);
    assert.ok(child.description, `${childPath} needs a description`);
    // A collection file and a Skillwerk file must not look alike.
    assert.equal((collections as readonly string[]).includes(key), false);
    checkSchema(child, childPath);
  }
}

test("schemas are strict, documented, and enforceable by the loader", () => {
  assert.deepEqual([...COLLECTIONS], [...collections]);
  assert.deepEqual(Object.keys(readSchema("skillwerk").properties ?? {}), [
    "version",
    ...collections,
  ]);
  for (const [name, schema] of schemas) {
    assert.equal(schema["x-collection"], name);
    // The address and the option show the same format version.
    assert.match(schema.$id ?? "", /\/schemas\/v1\//);
    assert.equal(schema.properties?.version?.const, 1);
    checkSchema(schema, name);
  }
});

test("the loader and a JSON Schema validator agree", () => {
  const ajv = new Ajv2020({ strict: false });
  for (const schema of schemas.values()) ajv.addSchema(schema);
  const shared = ajv.compile(readSchema("skillwerk"));
  const cases: Array<[(typeof collections)[number], unknown]> = [
    ...collections.map((name): [typeof name, unknown] => [
      name,
      schemaDefaults(schemas.get(name) as ConfigSchema),
    ]),
    ["clerkwork", { any: 1 }],
    ["apparatus", { web_screenshot: { quality: 101 } }],
    ["apparatus", { web_screenshot: { scale: "2" } }],
    ["gallimaufry", { baseline: { target: "1899" } }],
    ["gallimaufry", { baseline: { target: "2024", paths: [] } }],
    ["gazetteer", { publishing: { frontmatter_fields: ["tags"] } }],
    ["fettle", { github: { repository: "owner" } }],
    ["fettle", { automatic_skill_modification: true }],
    ["posthaste", { networks: { mastodon: { env: { host: "lower" } } } }],
    ["posthaste", { networks: { x: { enabled: true } } }],
    ["posthaste", { posting: { default_networks: ["bluesky"] } }],
  ];
  for (const [name, value] of cases) {
    const valid =
      validateConfig(schemas.get(name) as ConfigSchema, value).length === 0;
    assert.equal(
      shared({ [name]: value }),
      valid,
      `${name}: ${JSON.stringify(value)}`,
    );
  }
});

test("the Posthaste schema knows every credential name of the token helpers", () => {
  const networks = schemas.get("posthaste")?.properties?.networks?.properties;
  for (const id of ["reddit", "threads", "tumblr"])
    for (const [key, name] of Object.entries(providerFor(id).envDefaults))
      assert.equal(
        networks?.[id]?.properties?.env?.properties?.[key]?.default,
        name,
        `${id}.${key}`,
      );
});
