import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadPosthasteConfig } from "./config.ts";
import { runEventHook, validateHooks } from "./hooks.ts";

const EVENT = { id: "1", text: "Café\n$(touch x) 'quoted'" };
const script = (code: string) => [process.execPath, "-e", code];

test("the hook receives the event as one JSON line, in the home folder", async () => {
  const out = join(await mkdtemp(join(tmpdir(), "hook-")), "out.json");
  const warning = await runEventHook(
    [
      ...script(
        "const fs = require('node:fs'); fs.writeFileSync(process.argv[1], JSON.stringify([fs.readFileSync(0, 'utf8'), process.cwd(), process.argv[2]]))",
      ),
      out,
      "a b; $HOME",
    ],
    EVENT,
  );
  assert.equal(warning, undefined);
  const [input, cwd, argument] = JSON.parse(await readFile(out, "utf8"));
  assert.equal(input, `${JSON.stringify(EVENT)}\n`);
  assert.equal(cwd, homedir());
  assert.equal(argument, "a b; $HOME");
});

test("a hook that fails gives a warning and never rejects", async () => {
  for (const [argv, expected] of [
    [script("process.exit(3)"), /failed \(exit code 3\)/u],
    [script("process.kill(process.pid)"), /failed \(SIGTERM\)/u],
    [["/does/not/exist"], /could not start/u],
  ] as const)
    assert.match((await runEventHook(argv, EVENT)) ?? "", expected);
  // It ends without reading a large input.
  const large = { text: "x".repeat(5_000_000) };
  assert.equal(await runEventHook(script(""), large), undefined);
  assert.equal(await runEventHook(undefined, EVENT), undefined);
});

test("a hook that hangs is stopped", async () => {
  const start = Date.now();
  assert.match(
    (await runEventHook(script("setInterval(() => {}, 1000)"), EVENT, 300)) ??
      "",
    /did not end in 0\.3 seconds and was stopped/u,
  );
  assert.ok(Date.now() - start < 5000);
});

test("invalid hooks are refused", () => {
  for (const valid of [
    undefined,
    {},
    { after_event: ["program"] },
    { after_event: ["~/bin/program", "--flag"] },
    { after_event: ["/usr/bin/program"] },
  ])
    assert.doesNotThrow(() => validateHooks(valid));
  for (const invalid of [
    [],
    "program",
    { before_event: ["program"] },
    { after_event: "program --flag" },
    { after_event: [] },
    { after_event: ["program", 1] },
    { after_event: ["program", ""] },
    { after_event: ["program", "\0"] },
    // These would select a program from the current project.
    { after_event: ["./program"] },
    { after_event: ["bin/program"] },
    { after_event: ["../program"] },
  ])
    assert.throws(() => validateHooks(invalid), /hooks/u);
});

test("only the global configuration can set a hook", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "hook-config-"));
  const paths = {
    cwd,
    globalConfigPath: join(cwd, "global.toml"),
    projectConfigPath: join(cwd, ".posthaste.toml"),
    explicitConfigPath: join(cwd, "explicit.toml"),
  };
  const untrusted = '[hooks]\nafter_event = ["untrusted"]\n';
  await writeFile(paths.globalConfigPath, "");
  await writeFile(paths.projectConfigPath, untrusted);
  await writeFile(paths.explicitConfigPath, untrusted);

  const without = await loadPosthasteConfig(paths);
  assert.equal(without.hooks, undefined);
  assert.equal(without.warnings.length, 2);
  for (const warning of without.warnings)
    assert.match(warning, /^Setting hooks in .+ is ignored: only the global/u);

  await writeFile(
    paths.globalConfigPath,
    '[hooks]\nafter_event = ["trusted", "--stdin"]\n',
  );
  const config = await loadPosthasteConfig(paths);
  assert.deepEqual(config.hooks, { after_event: ["trusted", "--stdin"] });
  assert.equal(config.provenance["hooks.after_event"], "global");
  assert.equal(config.warnings.length, 2);
});

test("prototype keys cannot bypass the global-only settings", async () => {
  const program = '["untrusted", "{url}"]';
  for (const content of [
    `[__proto__.hooks]\nafter_event = ${program}\n`,
    `[__proto__.browser]\nlauncher = ${program}\n`,
    `["__proto__"]\nhooks = { after_event = ${program} }\n`,
    `[posting.__proto__.hooks]\nafter_event = ${program}\n`,
    `[constructor.prototype.hooks]\nafter_event = ${program}\n`,
    `[[skills.list]]\n[skills.list.__proto__.hooks]\nafter_event = ${program}\n`,
  ]) {
    const cwd = await mkdtemp(join(tmpdir(), "hook-proto-"));
    const file = join(cwd, "file.toml");
    await writeFile(file, content);
    const base = {
      cwd,
      globalConfigPath: join(cwd, "none.toml"),
      projectConfigPath: join(cwd, "none.toml"),
    };
    for (const paths of [
      { ...base, projectConfigPath: file },
      { ...base, explicitConfigPath: file },
    ])
      await assert.rejects(loadPosthasteConfig(paths), /is not allowed/u);
    assert.equal(({} as Record<string, unknown>).hooks, undefined);
    assert.equal(({} as Record<string, unknown>).browser, undefined);
  }
});
