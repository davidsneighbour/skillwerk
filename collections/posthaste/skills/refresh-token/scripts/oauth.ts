/**
 * Shared OAuth helpers for the refresh-token skill: redirect URI checks, the
 * loopback callback server, the hosted paste flow, the browser opener, JSON
 * token requests, and private dotenv writes. Nothing here prints tokens.
 */

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { platform, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { expandHomePath } from "../../posthaste-config/resources/config.ts";

/** Hosted callback page in `auth-site/`, shared by all hosted networks. */
export const HOSTED_CALLBACK_URI =
  "https://posthaste-tokenrefresh.netlify.app/callback";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname);
}

/**
 * Check a redirect URI. Loopback URIs need an explicit port. Hosted URIs
 * must use https and switch the run to the paste flow.
 */
export function parseRedirectUri(redirectUri: string): URL {
  const url = new URL(redirectUri);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Redirect URI must use http:// or https://.");
  }

  if (isLoopbackHost(url.hostname)) {
    if (!url.port) {
      throw new Error(
        "A loopback redirect URI must include an explicit local port.",
      );
    }

    return url;
  }

  if (url.protocol !== "https:") {
    throw new Error("A hosted (non-loopback) redirect URI must use https://.");
  }

  return url;
}

/**
 * Create a per-run OAuth state. The network id prefix lets the shared
 * hosted page show which network redirected to it; the random part is what
 * protects the flow.
 */
export function createState(network: string): string {
  return `${network}.${randomBytes(24).toString("base64url")}`;
}

/** Explain a callback server start failure without touching other programs. */
export function explainListenError(
  error: unknown,
  redirectUri: string,
  appSettingsUrl: string,
): Error {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  const url = new URL(redirectUri);
  if (code === "EADDRINUSE")
    return new Error(
      `Port ${url.port} on ${url.hostname} is already in use by another program, so the callback server cannot start. Do not stop that program for this. Choose a free port, add the new redirect URI (for example ${url.protocol}//${url.hostname}:<free-port>${url.pathname}) to the app at ${appSettingsUrl}, then run again with --redirect-uri set to exactly that URI.`,
    );
  if (code === "EACCES")
    return new Error(
      `Not allowed to listen on port ${url.port}. Use a port above 1024 that is registered as a redirect URI on the app.`,
    );
  return error instanceof Error ? error : new Error(String(error));
}

interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function runCommand(command: string, args: string[]): Promise<CommandResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      rejectPromise(new Error(`Failed to start ${command}: ${error.message}`));
    });
    child.on("close", (exitCode) => {
      resolvePromise({ exitCode: exitCode ?? 1, stdout, stderr });
    });
  });
}

async function generateSelfSignedCertificate(
  host: string,
): Promise<{ key: string; cert: string }> {
  const directory = await mkdtemp(join(tmpdir(), "posthaste-oauth-"));
  const keyPath = join(directory, "key.pem");
  const certPath = join(directory, "cert.pem");
  const subjectAltName =
    host === "localhost" ? "DNS:localhost,IP:127.0.0.1" : `IP:${host}`;
  try {
    const result = await runCommand("openssl", [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "1",
      "-subj",
      `/CN=${host}`,
      "-addext",
      `subjectAltName=${subjectAltName}`,
    ]);

    if (result.exitCode !== 0) {
      throw new Error(
        `Failed to create a temporary HTTPS certificate with openssl.\n${result.stderr.trim()}`,
      );
    }

    const [key, cert] = await Promise.all([
      readFile(keyPath, "utf8"),
      readFile(certPath, "utf8"),
    ]);
    return { key, cert };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** TLS material for an https loopback redirect URI, or undefined for http. */
export async function loopbackTlsOptions(
  redirectUrl: URL,
  httpsKey: string | undefined,
  httpsCert: string | undefined,
): Promise<{ key: string; cert: string } | undefined> {
  if (redirectUrl.protocol !== "https:") {
    return undefined;
  }

  if (httpsKey || httpsCert) {
    if (!httpsKey || !httpsCert) {
      throw new Error("Use --https-key and --https-cert together.");
    }

    const [key, cert] = await Promise.all([
      readFile(resolve(expandHomePath(httpsKey)), "utf8"),
      readFile(resolve(expandHomePath(httpsCert)), "utf8"),
    ]);
    return { key, cert };
  }

  return generateSelfSignedCertificate(redirectUrl.hostname);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function sendHtml(
  response: ServerResponse,
  statusCode: number,
  title: string,
  message: string,
): void {
  response.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(message)}</p>
</body>
</html>`);
}

const LOOPBACK_STATE_MISMATCH =
  "OAuth state mismatch — this callback doesn't match the authorization request from this run. This usually happens when a browser tab from a different/earlier run hits this callback server. Restart this command and use the authorization URL it prints this time, not a previously opened browser tab.";

const PASTED_STATE_MISMATCH =
  "OAuth state mismatch — the pasted callback doesn't match this run's authorization request. This usually means the callback is from a different/earlier run. Restart this command and use the authorization URL it prints this time, not a previously opened browser tab.";

export interface AuthorizationServer {
  code: Promise<string>;
  ready: Promise<void>;
}

export interface LoopbackServerOptions {
  redirectUrl: URL;
  expectedState: string;
  timeoutMs: number;
  label: string;
  appSettingsUrl: string;
  tls?: { key: string; cert: string } | undefined;
}

/** Start a one-request loopback callback server. */
export function startAuthorizationServer(
  options: LoopbackServerOptions,
): AuthorizationServer {
  const { redirectUrl, expectedState, timeoutMs, label, tls } = options;
  let resolveReady: () => void = () => {};
  let rejectReady: (error: Error) => void = () => {};
  const ready = new Promise<void>((resolvePromise, rejectPromise) => {
    resolveReady = resolvePromise;
    rejectReady = rejectPromise;
  });
  const code = new Promise<string>((resolvePromise, rejectPromise) => {
    let settled = false;
    const timeout = setTimeout(() => {
      finish(new Error(`Timed out waiting for the ${label} OAuth callback.`));
    }, timeoutMs);
    const handler = (request: IncomingMessage, response: ServerResponse) => {
      try {
        const requestUrl = new URL(
          request.url ?? "/",
          `${redirectUrl.protocol}//${redirectUrl.host}`,
        );

        if (requestUrl.pathname !== redirectUrl.pathname) {
          sendHtml(
            response,
            404,
            "Not found",
            "This OAuth helper only handles the configured callback path.",
          );
          return;
        }

        const error = requestUrl.searchParams.get("error");

        if (error) {
          sendHtml(
            response,
            400,
            "Authorization failed",
            `${label} returned an OAuth error. You can close this tab.`,
          );
          finish(new Error(`${label} returned OAuth error: ${error}`));
          return;
        }

        if (requestUrl.searchParams.get("state") !== expectedState) {
          sendHtml(
            response,
            400,
            "State mismatch",
            "The OAuth state did not match. You can close this tab.",
          );
          finish(new Error(LOOPBACK_STATE_MISMATCH));
          return;
        }

        const received = requestUrl.searchParams.get("code");

        if (!received) {
          sendHtml(
            response,
            400,
            "Missing code",
            `${label} did not include an authorization code. You can close this tab.`,
          );
          finish(new Error("OAuth callback did not include a code."));
          return;
        }

        sendHtml(
          response,
          200,
          `${label} authorization received`,
          "The helper is storing the credentials securely. You can close this tab.",
        );
        finish(undefined, received);
      } catch (error) {
        sendHtml(
          response,
          500,
          "Callback error",
          "The local OAuth helper failed. You can close this tab.",
        );
        finish(error instanceof Error ? error : new Error(String(error)));
      }
    };
    const server = tls
      ? createHttpsServer(tls, handler)
      : createHttpServer(handler);

    function finish(error?: Error, value?: string): void {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);
      server.close();

      if (error) {
        rejectPromise(error);
        return;
      }

      resolvePromise(value as string);
    }

    server.once("error", (error) => {
      const explained = explainListenError(
        error,
        redirectUrl.href,
        options.appSettingsUrl,
      );
      rejectReady(explained);
      finish(explained);
    });

    server.listen(Number(redirectUrl.port), redirectUrl.hostname, () => {
      resolveReady();
    });
  });
  // The caller awaits `ready` first; keep a start failure from also being
  // reported as an unhandled rejection of `code`.
  code.catch(() => {});

  return { code, ready };
}

/**
 * Read the authorization code from a pasted callback URL. A bare code is
 * accepted as is, because it carries no state to check.
 */
export function codeFromPastedCallback(
  pasted: string,
  expectedState: string,
  label: string,
): string {
  const value = pasted.trim();

  if (!value) {
    throw new Error("No callback URL or code was entered.");
  }

  if (!value.includes("://")) {
    return value;
  }

  const callbackUrl = new URL(value);
  const error = callbackUrl.searchParams.get("error");

  if (error) {
    const description =
      callbackUrl.searchParams.get("error_description") ??
      callbackUrl.searchParams.get("error_message");
    throw new Error(
      `${label} returned OAuth error: ${error}${description ? ` (${description})` : ""}`,
    );
  }

  if (callbackUrl.searchParams.get("state") !== expectedState) {
    throw new Error(PASTED_STATE_MISMATCH);
  }

  const code = callbackUrl.searchParams.get("code");

  if (!code) {
    throw new Error("The pasted callback URL did not include a code.");
  }

  return code;
}

/** Ask on standard input for the callback URL from the hosted page. */
export async function promptForHostedCallbackCode(
  expectedState: string,
  label: string,
): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  try {
    const pasted = await rl.question(
      "Paste the full callback URL shown on the hosted page (or just the code): ",
    );
    return codeFromPastedCallback(pasted, expectedState, label);
  } finally {
    rl.close();
  }
}

export function openBrowser(url: string): void {
  const opener =
    platform() === "darwin"
      ? "open"
      : platform() === "win32"
        ? "cmd"
        : "xdg-open";
  const args = platform() === "win32" ? ["/c", "start", "", url] : [url];
  const child = spawn(opener, args, { detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}

/** Turn a lifetime in seconds into an ISO timestamp. */
export function expiresAtFromSeconds(
  expiresIn: number | undefined,
  now = Date.now(),
): string | undefined {
  if (typeof expiresIn !== "number" || !Number.isFinite(expiresIn)) {
    return undefined;
  }

  return new Date(now + expiresIn * 1000).toISOString();
}

/** Pick a readable message from an OAuth error body. */
export function oauthErrorMessage(json: Record<string, unknown>): string {
  const error = json.error;

  if (typeof error === "string") {
    return typeof json.error_description === "string"
      ? json.error_description
      : error;
  }

  if (error && typeof error === "object") {
    const nested = error as { message?: unknown; type?: unknown };
    if (typeof nested.message === "string") return nested.message;
    if (typeof nested.type === "string") return nested.type;
  }

  for (const key of ["error_message", "message"]) {
    if (typeof json[key] === "string") return json[key] as string;
  }

  return "unknown error";
}

/**
 * Send a token request and parse the JSON answer. The error names the
 * request and the HTTP status, never the request body.
 */
export async function fetchTokenJson<T extends object>(
  url: string,
  init: RequestInit,
  label: string,
): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  let json: Record<string, unknown>;

  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      `${label} returned non-JSON response with HTTP ${response.status}.`,
    );
  }

  if (!response.ok || json.error) {
    throw new Error(
      `${label} failed with HTTP ${response.status}: ${oauthErrorMessage(json)}`,
    );
  }

  return json as T;
}

async function assertPrivateDotenv(
  dotenvPath: string,
  fixPermissions: boolean,
): Promise<void> {
  try {
    const details = await stat(dotenvPath);

    if ((details.mode & 0o077) === 0) {
      return;
    }

    if (!fixPermissions) {
      throw new Error(
        `${dotenvPath} is readable by group/others. Run chmod 600 ${dotenvPath} first, or rerun with --fix-permissions.`,
      );
    }

    await chmod(dotenvPath, 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") {
      return;
    }

    throw error;
  }
}

function shellQuote(value: string): string {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("$", "\\$").replaceAll("`", "\\`")}"`;
}

/** Replace or append KEY=value lines. Other lines stay as they are. */
export function updateDotenvContent(
  content: string,
  values: Record<string, string>,
): string {
  const keys = Object.keys(values);
  const lines = content.length > 0 ? content.split("\n") : [];
  const seen = new Set<string>();
  const updated = lines.map((line) => {
    for (const key of keys) {
      const pattern = new RegExp(`^(\\s*(?:export\\s+)?${key}\\s*=).*$`);

      if (pattern.test(line)) {
        seen.add(key);
        return line.replace(
          pattern,
          (_match, prefix: string) =>
            `${prefix}${shellQuote(values[key] as string)}`,
        );
      }
    }

    return line;
  });

  for (const key of keys) {
    if (!seen.has(key)) {
      updated.push(`${key}=${shellQuote(values[key] as string)}`);
    }
  }

  return `${updated.join("\n").replace(/\n*$/u, "")}\n`;
}

/**
 * Refuse to write credentials into a Git work tree unless Git ignores the
 * file. Files outside a repository, such as `~/.env`, are fine.
 */
export function assertIgnoredByGit(dotenvPath: string): void {
  const resolved = resolve(expandHomePath(dotenvPath));
  const result = spawnSync("git", ["check-ignore", "-q", "--", resolved], {
    cwd: dirname(resolved),
    stdio: "ignore",
  });

  // 0: ignored. 1: inside a repository and not ignored. Other codes: no
  // repository, the directory does not exist yet, or Git is missing.
  if (result.status === 1) {
    throw new Error(
      `${resolved} is inside a Git repository and Git does not ignore it. Add it to .gitignore before storing credentials there.`,
    );
  }
}

/** Write values to a private dotenv file through an atomic rename. */
export async function writeDotenvValues(
  dotenvPath: string,
  values: Record<string, string>,
  fixPermissions: boolean,
): Promise<string> {
  const resolved = resolve(expandHomePath(dotenvPath));
  await assertPrivateDotenv(resolved, fixPermissions);
  await mkdir(dirname(resolved), { recursive: true, mode: 0o700 });

  let existing = "";

  try {
    existing = await readFile(resolved, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException | undefined)?.code !== "ENOENT") {
      throw error;
    }
  }

  const tempPath = `${resolved}.${process.pid}.tmp`;
  await writeFile(tempPath, updateDotenvContent(existing, values), {
    encoding: "utf8",
    mode: 0o600,
  });
  await chmod(tempPath, 0o600);
  await rename(tempPath, resolved);
  await chmod(resolved, 0o600);
  return resolved;
}
