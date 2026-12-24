import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { collections } from "./collections.ts";
import { configTargets } from "./config-targets.ts";

// Copies the configuration loader and schemas into the collections. With
// `--check`, it only reports outdated files. The website builds the option list
// of each collection from the same schemas.

/** The newest configuration format. */
const schemas = join("config", "schemas", "v1");

const outputs = new Map<string, string>();
const loader = readFileSync("config/skillwerk-config.ts", "utf8");
// The address without a version always gives the newest format.
for (const file of readdirSync(schemas))
  outputs.set(
    join("config", "schemas", file),
    readFileSync(join(schemas, file), "utf8"),
  );
for (const collection of collections) {
  const source = readFileSync(
    join(schemas, `${collection}.schema.json`),
    "utf8",
  );
  const root = join("collections", collection);
  for (const target of configTargets[collection] ?? []) {
    outputs.set(join(root, target, "skillwerk-config.ts"), loader);
    outputs.set(join(root, target, "skillwerk-config.schema.json"), source);
  }
}

const check = process.argv.includes("--check");
const outdated = [...outputs].filter(
  ([path, content]) =>
    !existsSync(path) || readFileSync(path, "utf8") !== content,
);
for (const [path, content] of outdated) {
  if (check) {
    console.error(`FAIL ${path} is outdated; run npm run config:sync`);
    process.exitCode = 1;
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    console.log(`Updated ${path}`);
  }
}
if (outdated.length === 0) console.log("Configuration files are current.");
