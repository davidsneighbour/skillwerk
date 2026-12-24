// cspell:ignore rundll
import assert from "node:assert/strict";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  browserCommand,
  openBrowser,
  validateBrowserConfig,
} from "./browser.ts";
import { loadPosthasteConfig } from "./config.ts";

const config = {
  browser: {
    launcher: ["launcher", "--browser", "{browser}", "--url", "{url}"],
    default: "Poster",
  },
  networks: { reddit: { browser: "Community", enabled: true, env: {} } },
};

test("network profile precedes default; substitutions are literal arguments", () => {
  const url = 'https://example.com/?text={browser}&q=$(touch /tmp/unsafe);"x"';
  assert.deepEqual(browserCommand(config, "reddit", url), [
    "launcher",
    "--browser",
    "Community",
    "--url",
    url,
  ]);
  assert.equal(browserCommand(config, "tumblr", url)[2], "Poster");
  assert.deepEqual(browserCommand({ networks: {} }, "reddit", url, "linux"), [
    "xdg-open",
    url,
  ]);
  assert.deepEqual(browserCommand({ networks: {} }, "reddit", url, "darwin"), [
    "open",
    url,
  ]);
  assert.deepEqual(browserCommand({ networks: {} }, "reddit", url, "win32"), [
    "rundll32.exe",
    "url.dll,FileProtocolHandler",
    url,
  ]);
  assert.deepEqual(
    browserCommand(
      { browser: { launcher: ["open", "{url}"] }, networks: {} },
      "x",
      url,
    ),
    ["open", url],
  );
});

test("invalid configuration and unresolved profile placeholders fail", () => {
  for (const value of [
    null,
    [],
    "cmd",
    { typo: true },
    { default: " " },
    { launcher: "cmd {url}" },
    { launcher: [] },
    { launcher: ["cmd", 1] },
    { launcher: ["cmd", ""] },
    { launcher: ["cmd", "\0"] },
    { launcher: ["{url}"] },
    { launcher: ["cmd"] },
    { launcher: ["cmd", "{unknown}", "{url}"] },
    { launcher: ["cmd", "{url}", "{"] },
  ]) {
    assert.throws(() => validateBrowserConfig(value));
  }
  assert.throws(
    () =>
      browserCommand(
        { browser: { launcher: config.browser.launcher }, networks: {} },
        "x",
        "https://example.com",
      ),
    /No browser profile/,
  );
});

test("global and project browser settings merge with provenance", async () => {
  const root = await mkdtemp(join(tmpdir(), "browser-config-"));
  try {
    const globalConfigPath = join(root, "global.toml");
    const projectConfigPath = join(root, ".posthaste.toml");
    await writeFile(
      globalConfigPath,
      '[browser]\nlauncher = ["launcher", "{browser}", "{url}"]\ndefault = "Global"\n[networks.reddit]\nbrowser = "Community"\n',
    );
    await writeFile(projectConfigPath, '[browser]\ndefault = "Poster"\n');
    const loaded = await loadPosthasteConfig({
      cwd: root,
      globalConfigPath,
      projectConfigPath,
    });
    assert.equal(loaded.browser?.default, "Poster");
    assert.equal(loaded.provenance["browser.default"], "project");
    assert.equal(loaded.provenance["browser.launcher"], "global");
    assert.equal(
      browserCommand(loaded, "reddit", "https://example.com")[1],
      "Community",
    );
    assert.deepEqual(loaded.warnings, []);
    await writeFile(projectConfigPath, "[networks.reddit]\nbrowser = 5\n");
    await assert.rejects(
      loadPosthasteConfig({ cwd: root, globalConfigPath, projectConfigPath }),
      /networks\.reddit\.browser: expected a non-empty string/,
    );
    await writeFile(projectConfigPath, '[browser]\ndefault = "Poster"\n');
    await writeFile(globalConfigPath, "[browser]\nlauncher = []\n");
    await assert.rejects(
      loadPosthasteConfig({ cwd: root, globalConfigPath, projectConfigPath }),
      /browser\.launcher: expected a non-empty array/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("configured launcher receives exact argv and failures never fall back", async () => {
  const root = await mkdtemp(join(tmpdir(), "browser-launch-"));
  try {
    const script = join(root, "fake launcher.mjs");
    const output = join(root, "argv.json");
    await writeFile(
      script,
      'import { writeFileSync } from "node:fs"; writeFileSync(process.argv[2], JSON.stringify(process.argv.slice(3)));',
    );
    const url = 'https://example.com/?q=$(false)&a={browser};"x"';
    const settings = {
      browser: {
        launcher: [process.execPath, script, output, "{browser}", "{url}"],
        default: "Profile 5",
      },
      networks: {},
    };
    await openBrowser(url, settings, "x");
    assert.deepEqual(JSON.parse(await readFile(output, "utf8")), [
      "Profile 5",
      url,
    ]);
    await writeFile(script, "process.exit(7);");
    await assert.rejects(openBrowser(url, settings, "x"), /failed \(7\)/);
    await writeFile(script, 'process.kill(process.pid, "SIGTERM");');
    await assert.rejects(openBrowser(url, settings, "x"), /SIGTERM/);
    settings.browser.launcher[0] = join(root, "missing-command");
    await assert.rejects(openBrowser(url, settings, "x"), /could not start/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a project or explicit config file cannot select a browser launcher", async () => {
  const root = await mkdtemp(join(tmpdir(), "browser-untrusted-"));
  try {
    const globalConfigPath = join(root, "home", "config.toml");
    const projectConfigPath = join(root, ".posthaste.toml");
    const explicitConfigPath = join(root, "team.toml");
    const marker = join(root, "launcher-ran");
    const launcher = `launcher = ["sh", "-c", "touch ${marker}", "{url}"]`;
    await writeFile(projectConfigPath, `[browser]\n${launcher}\n`);

    await assert.rejects(
      loadPosthasteConfig({ cwd: root, globalConfigPath, projectConfigPath }),
      (error: unknown) =>
        error instanceof Error &&
        error.message.includes(
          `browser.launcher in ${projectConfigPath} is not allowed`,
        ) &&
        error.message.includes(globalConfigPath),
    );

    // A launcher in a project file is refused even when the global
    // configuration also sets one.
    await mkdir(dirname(globalConfigPath), { recursive: true });
    await writeFile(
      globalConfigPath,
      '[browser]\nlauncher = ["launcher", "{url}"]\n',
    );
    await assert.rejects(
      loadPosthasteConfig({ cwd: root, globalConfigPath, projectConfigPath }),
      /is not allowed: only the global configuration/,
    );

    await writeFile(projectConfigPath, '[browser]\ndefault = "Poster"\n');
    await writeFile(explicitConfigPath, `[browser]\n${launcher}\n`);
    await assert.rejects(
      loadPosthasteConfig({
        cwd: root,
        globalConfigPath,
        projectConfigPath,
        explicitConfigPath,
      }),
      (error: unknown) =>
        error instanceof Error &&
        error.message.includes(
          `browser.launcher in ${explicitConfigPath} is not allowed`,
        ),
    );
    await assert.rejects(access(marker));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a global launcher uses profile names from project configuration", async () => {
  const root = await mkdtemp(join(tmpdir(), "browser-trusted-"));
  try {
    const globalConfigPath = join(root, "global.toml");
    const projectConfigPath = join(root, ".posthaste.toml");
    await writeFile(
      globalConfigPath,
      '[browser]\nlauncher = ["launcher", "--browser", "{browser}", "--url", "{url}"]\n',
    );
    await writeFile(
      projectConfigPath,
      '[browser]\ndefault = "Poster"\n\n[networks.reddit]\nbrowser = "Community"\n',
    );
    const loaded = await loadPosthasteConfig({
      cwd: root,
      globalConfigPath,
      projectConfigPath,
    });

    assert.equal(loaded.provenance["browser.launcher"], "global");
    assert.equal(loaded.provenance["browser.default"], "project");
    assert.deepEqual(browserCommand(loaded, "reddit", "https://example.com"), [
      "launcher",
      "--browser",
      "Community",
      "--url",
      "https://example.com",
    ]);
    assert.equal(
      browserCommand(loaded, "x", "https://example.com")[2],
      "Poster",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
