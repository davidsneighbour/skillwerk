import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("the Patreon pages must be on patreon.com", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "patreon-config-"));
  try {
    await writeFile(
      join(cwd, ".posthaste.toml"),
      "[credentials]\nuse_global = false\n",
    );
    const run = async (dotenv: string) => {
      await writeFile(join(cwd, ".env"), dotenv);
      return spawnSync(
        process.execPath,
        [join(import.meta.dirname, "patreon-config.ts")],
        { cwd, encoding: "utf8", env: { PATH: process.env.PATH, HOME: cwd } },
      );
    };
    const valid = await run(
      "PATREON_DASHBOARD_URL=https://www.patreon.com/home\n",
    );
    assert.equal(valid.status, 0, valid.stderr);
    assert.deepEqual(JSON.parse(valid.stdout), {
      network: "patreon",
      loginUrl: "https://www.patreon.com/login",
      dashboardUrl: "https://www.patreon.com/home",
    });
    for (const line of [
      "PATREON_LOGIN_URL=https://patreon.com.evil.example/login",
      "PATREON_LOGIN_URL=https://evilpatreon.com/login",
      "PATREON_LOGIN_URL=https://patreon.com@evil.example/login",
      "PATREON_LOGIN_URL=http://www.patreon.com/login",
      "PATREON_DASHBOARD_URL=https://evil.example/",
    ]) {
      const result = await run(`${line}\n`);
      assert.equal(result.status, 1, line);
      assert.equal(result.stdout, "", line);
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
