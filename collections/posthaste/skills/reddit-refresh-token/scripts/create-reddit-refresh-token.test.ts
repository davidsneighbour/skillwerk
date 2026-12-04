import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  defaultScope,
  explainListenError,
  missingScopes,
} from "./create-reddit-refresh-token.ts";

// cspell:ignore modposts

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  "create-reddit-refresh-token.ts",
);

test("auto-approval asks for the read and modposts scopes", () => {
  assert.equal(defaultScope(undefined), "identity submit");
  assert.equal(defaultScope("false"), "identity submit");
  assert.equal(defaultScope("true"), "identity submit read modposts");
});

test("missingScopes compares the request with the grant", () => {
  assert.deepEqual(
    missingScopes("identity submit read modposts", "identity submit"),
    ["read", "modposts"],
  );
  assert.deepEqual(missingScopes("identity submit", "submit,identity"), []);
  assert.deepEqual(missingScopes("identity submit", "*"), []);
});

test("a used port gives a clear message that names the port", () => {
  const error = Object.assign(new Error("listen EADDRINUSE"), {
    code: "EADDRINUSE",
  });
  const message = explainListenError(
    error,
    "http://127.0.0.1:8765/callback",
  ).message;
  assert.match(message, /Port 8765 on 127\.0\.0\.1 is already in use/u);
  assert.match(message, /Do not stop that program/u);
  assert.match(message, /--redirect-uri/u);
});

test("the helper stops with the port message when the port is taken", async () => {
  const blocker = createServer();
  await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
  const address = blocker.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const dir = await mkdtemp(join(tmpdir(), "reddit-token-"));
  const dotenv = join(dir, ".env");
  await writeFile(
    dotenv,
    `REDDIT_CLIENT_ID=fixture\nREDDIT_CLIENT_SECRET=fixture\nREDDIT_USER_AGENT=test/1.0\nREDDIT_REDIRECT_URI=http://127.0.0.1:${address.port}/callback\n`,
    { mode: 0o600 },
  );
  try {
    const run = spawnSync(
      process.execPath,
      [SCRIPT, "--write-env", "--no-open", "--dotenv", dotenv],
      {
        cwd: dir,
        encoding: "utf8",
        env: { PATH: process.env.PATH ?? "", HOME: dir },
        timeout: 20_000,
      },
    );
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stdout, /Redirect URI \(saved in REDDIT_REDIRECT_URI\)/u);
    assert.match(run.stderr, new RegExp(`Port ${address.port} on 127`, "u"));
  } finally {
    blocker.close();
  }
});
