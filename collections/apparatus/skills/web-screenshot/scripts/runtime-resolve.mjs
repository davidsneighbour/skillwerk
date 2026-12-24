// Preloaded by runtime.mjs. Node.js resolves a package from the folder of the
// importing file, but the skill has no node_modules: its packages are in the
// shared runtime. Resolve the packages of the skill's own scripts from there.
import { isBuiltin, registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const runtimeDir = process.env.APPARATUS_RUNTIME_DIR;
if (!runtimeDir) throw new Error("APPARATUS_RUNTIME_DIR is not set.");

const scripts = new URL("./", import.meta.url).href;
const runtime = pathToFileURL(join(runtimeDir, "package.json")).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    const isPackage =
      /^[@a-z0-9]/iu.test(specifier) &&
      !URL.canParse(specifier) &&
      !isBuiltin(specifier);
    return nextResolve(
      specifier,
      isPackage && context.parentURL?.startsWith(scripts)
        ? { ...context, parentURL: runtime }
        : context,
    );
  },
});
