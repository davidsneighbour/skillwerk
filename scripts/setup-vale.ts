import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (process.argv.includes("--help")) {
  console.log(
    "Usage: node scripts/setup-vale.ts\nLink the installed global Vale package settings and dictionaries into the local styles directory.",
  );
} else {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const local = join(root, ".vale/styles");
  const config = JSON.parse(
    execFileSync("vale", ["ls-config"], { cwd: root, encoding: "utf8" }),
  ) as { Paths: string[] };
  const shared = config.Paths.find(
    (path) =>
      resolve(path) !== resolve(local) &&
      existsSync(join(path, ".vale-config")),
  );
  if (!shared) {
    throw new Error(
      "No installed global Vale package configuration found. Sync the global configuration first.",
    );
  }
  for (const asset of [".vale-config", "config/dictionaries"]) {
    const source = join(shared, asset);
    const target = join(local, asset);
    if (!existsSync(source))
      throw new Error(`Missing global Vale asset: ${source}`);
    mkdirSync(dirname(target), { recursive: true });
    const current = lstatSync(target, { throwIfNoEntry: false });
    if (current) {
      if (!current.isSymbolicLink())
        throw new Error(`Refusing to replace ${target}`);
      unlinkSync(target);
    }
    symlinkSync(relative(dirname(target), source), target, "dir");
    console.log(`Linked ${asset} to ${source}`);
  }
}
