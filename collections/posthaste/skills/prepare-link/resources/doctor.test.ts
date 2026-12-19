import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  type CommandResult,
  checkCrosspostPin,
  checkIgnoredSecret,
  checkNode,
  checkPackage,
  checkPosthasteConfig,
  checkSecretFileMode,
  checkWorkspaceDirectory,
  compareVersions,
  type DoctorCheck,
  type DoctorDeps,
  nodeVersionSupported,
  POSTHASTE_CONFIG_MODULE,
  readinessChecks,
  runDoctor,
  summarise,
} from "./doctor.ts";

const DOCTOR = join(dirname(fileURLToPath(import.meta.url)), "doctor.ts");
const SECRET = "doctor-secret-value-do-not-print";

test("Node.js versions follow type stripping and import.meta.main support", () => {
  assert.equal(compareVersions("v22.18.0", "22.9.9"), 1);
  assert.equal(compareVersions("24.2.0", "24.2.0"), 0);
  assert.equal(nodeVersionSupported("22.17.1"), false);
  assert.equal(nodeVersionSupported("22.18.0"), true);
  assert.equal(nodeVersionSupported("23.11.0"), false);
  assert.equal(nodeVersionSupported("24.1.0"), false);
  assert.equal(nodeVersionSupported("24.2.0"), true);
  assert.equal(nodeVersionSupported("26.0.0"), true);

  assert.equal(checkNode("20.19.0").status, "fail");
  assert.equal(checkNode("24.5.0", ["v26.1.0", "v24.6.0"]).status, "warn");
  assert.equal(checkNode("24.6.0", ["v26.1.0", "v24.6.0"]).status, "pass");
  assert.match(checkNode("24.6.0").detail, /not checked online/u);
});

test("packages are missing, broken, outdated, or current", () => {
  const options = {
    purpose: "Needed.",
    install: "npm install --save-dev sharp",
    checkedOnline: true,
  };
  const missing = checkPackage("sharp", undefined, undefined, options);
  assert.equal(missing.status, "fail");
  assert.match(
    missing.actions?.[0] ?? "",
    /Do not install it without consent/u,
  );
  assert.equal(
    checkPackage(
      "sharp",
      { version: "1.0.0", loadError: "no binary" },
      "1.0.0",
      options,
    ).status,
    "fail",
  );
  assert.equal(
    checkPackage("sharp", { version: "1.0.0" }, "1.1.0", options).status,
    "warn",
  );
  assert.equal(
    checkPackage("sharp", { version: "1.1.0" }, "1.1.0", options).status,
    "pass",
  );
});

test("a new Crosspost major release is reported, not used", () => {
  assert.equal(checkCrosspostPin("1.4.0").status, "pass");
  assert.equal(checkCrosspostPin("2.0.0").status, "warn");
  assert.match(checkCrosspostPin(undefined).detail, /not checked online/u);
});

test("dotenv files must be private to their owner", () => {
  const open = checkSecretFileMode("/p/.env", 0o100644, "project");
  assert.equal(open.status, "fail");
  assert.match(open.detail, /mode 644/u);
  assert.match(open.actions?.[0] ?? "", /chmod 600 \/p\/\.env/u);
  assert.equal(
    checkSecretFileMode("/p/.env", 0o100600, "project").status,
    "pass",
  );
});

test("the workspace must exist and no one else may write to it", async () => {
  const root = await mkdtemp(join(tmpdir(), "doctor-workspace-"));
  const workspace = join(root, ".posthaste");
  assert.equal(
    (await checkWorkspaceDirectory(workspace, ".posthaste")).status,
    "fail",
  );
  await mkdir(workspace);
  await chmod(workspace, 0o777);
  const shared = await checkWorkspaceDirectory(workspace, ".posthaste");
  assert.equal(shared.status, "fail");
  assert.match(shared.actions?.[0] ?? "", /chmod go-w/u);
  await chmod(workspace, 0o700);
  assert.equal(
    (await checkWorkspaceDirectory(workspace, ".posthaste")).status,
    "pass",
  );
});

test("credential files must be ignored and untracked in the repository", () => {
  const git =
    (answers: Record<string, CommandResult>) =>
    (_command: string, args: string[]): CommandResult =>
      answers[args[0] ?? ""] ?? { status: 0, stdout: "" };
  const deps = (answers: Record<string, CommandResult>) => ({
    cwd: "/p",
    run: git(answers),
  });

  assert.equal(
    checkIgnoredSecret(deps({}), "/home/me/.env", "ignored:global").status,
    "skip",
  );
  assert.equal(
    checkIgnoredSecret(
      deps({ "rev-parse": { status: 128, stdout: "" } }),
      "/p/.env",
      "x",
    ).status,
    "skip",
  );
  const tracked = checkIgnoredSecret(
    deps({ "ls-files": { status: 0, stdout: ".env\n" } }),
    "/p/.env",
    "x",
  );
  assert.equal(tracked.status, "fail");
  assert.match(tracked.actions?.[0] ?? "", /git rm --cached -- \.env/u);
  assert.equal(
    checkIgnoredSecret(
      deps({ "check-ignore": { status: 1, stdout: "" } }),
      "/p/.env",
      "x",
    ).status,
    "fail",
  );
  assert.equal(checkIgnoredSecret(deps({}), "/p/.env", "x").status, "pass");
});

test("readiness results become credential checks", () => {
  const checks = readinessChecks({
    networks: [
      {
        network: "mastodon",
        status: "ready",
        reasons: [],
        actions: [],
        warnings: [],
        online: "passed",
      },
      {
        network: "threads",
        status: "ready",
        reasons: [],
        actions: ["Run refresh-token --network threads --refresh-existing"],
        warnings: ["The stored access token expires at 2026-12-06."],
        online: "passed",
      },
      {
        network: "reddit",
        status: "needs_reauth",
        reasons: ["Authentication failed."],
        actions: ["Run refresh-token --network reddit"],
        warnings: [],
        online: "failed",
      },
      {
        network: "nostr",
        status: "disabled",
        reasons: [],
        actions: [],
        warnings: [],
        online: "skipped",
      },
    ],
    localChecks: [
      { name: "workspace", ok: false, detail: "duplicate" },
      { name: "npm-cache", ok: false, detail: "not writable" },
    ],
  });
  const status = Object.fromEntries(
    checks.map((check) => [check.name, check.status]),
  );
  assert.deepEqual(status, {
    "network:mastodon": "pass",
    "network:threads": "warn",
    "network:reddit": "fail",
    "network:nostr": "skip",
    "npm-cache": "fail",
  });
  assert.equal(readinessChecks({ networks: [] })[0]?.status, "warn");
});

test("a missing smol-toml stops before configuration checks", async () => {
  const deps: DoctorDeps = {
    cwd: "/p",
    home: "/h",
    nodeVersion: "26.0.0",
    offline: true,
    targetNetworks: [],
    run: () => ({ status: 0, stdout: "1.0.0\n" }),
    installedPackage: async (name) =>
      name === "sharp" ? { version: "0.35.5" } : undefined,
    latestVersion: async () => assert.fail("offline must not look up versions"),
    nodeReleases: async () => assert.fail("offline must not look up Node.js"),
    readiness: () => assert.fail("readiness needs smol-toml"),
  };
  const checks = await runDoctor(deps);
  const last = checks.at(-1) as DoctorCheck;
  assert.equal(checks.find((c) => c.name === "smol-toml")?.status, "fail");
  assert.equal(last.area, "configuration");
  assert.equal(last.status, "skip");
  assert.equal(summarise(checks).healthy, false);
});

test("the doctor reports an unsafe project without printing secrets", async () => {
  const root = await mkdtemp(join(tmpdir(), "doctor-project-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  await mkdir(home, { recursive: true });
  await mkdir(cwd, { recursive: true });
  await writeFile(
    join(cwd, ".posthaste.toml"),
    "[credentials]\nuse_global = false\n",
  );
  await writeFile(join(cwd, ".env"), `MASTODON_ACCESS_TOKEN=${SECRET}\n`, {
    mode: 0o644,
  });
  await chmod(join(cwd, ".env"), 0o644);
  await writeFile(join(home, ".env"), `BLUESKY_PASSWORD=${SECRET}\n`, {
    mode: 0o644,
  });
  const git = spawnSync("git", ["init", "-q"], { cwd });
  if (git.error || git.status !== 0) return;

  const result = spawnSync(process.execPath, [DOCTOR, "--offline"], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: home },
  });
  assert.equal(result.status, 3, result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(SECRET, "u"));
  const report = JSON.parse(result.stdout) as {
    checks: DoctorCheck[];
  };
  const status = (name: string) =>
    report.checks.find((check) => check.name === name)?.status;

  assert.equal(status("project"), "pass");
  assert.equal(status("dotenv:project"), "fail");
  // use_global = false: the global ~/.env is not read, so not checked.
  assert.equal(status("dotenv:global"), undefined);
  assert.equal(status("workspace"), "fail");
  assert.equal(status("ignored:.env"), "fail");
  assert.equal(status("ignored:.posthaste"), "fail");
  assert.equal(status("network:mastodon"), "fail");
});

test("a missing posthaste-config skill is reported and stops before configuration checks", async () => {
  assert.equal(checkPosthasteConfig(true).status, "pass");
  const deps: DoctorDeps = {
    cwd: "/p",
    home: "/h",
    nodeVersion: "26.0.0",
    offline: true,
    targetNetworks: [],
    run: () => ({ status: 0, stdout: "1.0.0\n" }),
    installedPackage: async (name) =>
      name === "sharp" ? { version: "0.35.5" } : { version: "1.1.0" },
    latestVersion: async () => assert.fail("offline must not look up versions"),
    nodeReleases: async () => assert.fail("offline must not look up Node.js"),
    readiness: () => assert.fail("readiness needs posthaste-config"),
    posthasteConfigInstalled: () => false,
  };
  const checks = await runDoctor(deps);
  const config = checks.find((c) => c.name === "posthaste-config");
  assert.equal(config?.status, "fail");
  assert.match(config?.detail ?? "", /ERR_MODULE_NOT_FOUND/);
  assert.match(config?.actions?.[0] ?? "", /--skill posthaste-config/);
  const last = checks.at(-1) as DoctorCheck;
  assert.equal(last.area, "configuration");
  assert.equal(last.status, "skip");
  assert.equal(summarise(checks).healthy, false);
});

test("the posthaste-config module path points at the sibling skill", () => {
  assert.ok(
    fileURLToPath(POSTHASTE_CONFIG_MODULE).endsWith(
      join("skills", "posthaste-config", "resources", "config.ts"),
    ),
  );
});

test("the doctor loads an explicit config file and reports a missing one", async () => {
  const root = await mkdtemp(join(tmpdir(), "doctor-explicit-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  await mkdir(home, { recursive: true });
  await mkdir(cwd, { recursive: true });
  await writeFile(
    join(cwd, ".posthaste.toml"),
    "[credentials]\nuse_global = false\n",
  );
  const missing = join(cwd, "missing.toml");

  const result = spawnSync(
    process.execPath,
    [DOCTOR, "--offline", "--config", missing],
    {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "", HOME: home },
    },
  );
  assert.equal(result.status, 3, result.stderr);
  const report = JSON.parse(result.stdout) as { checks: DoctorCheck[] };
  const configuration = report.checks.find(
    (check) => check.name === "configuration",
  );
  assert.equal(configuration?.status, "fail");
  assert.ok(
    configuration?.detail.includes(
      `Explicit Posthaste config file not found: ${missing}`,
    ),
  );
});
