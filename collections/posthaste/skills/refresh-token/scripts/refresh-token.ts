#!/usr/bin/env node

/**
 * Create or refresh OAuth credentials for one Posthaste network and store
 * them in a private dotenv file. Tokens and authorization codes are never
 * printed.
 */

import { openBrowser } from "../../posthaste-config/resources/browser.ts";
import type { ResolvedPosthasteConfig } from "../../posthaste-config/resources/config.ts";
import {
  assertProjectSetup,
  envNameFor,
  loadPosthasteConfig,
  POSTHASTE_SHARED_NETWORKS,
} from "../../posthaste-config/resources/config.ts";
import {
  assertCredentialTrust,
  readDotenv,
} from "../../posthaste-config/resources/dotenv.ts";
import {
  type AuthorizationServer,
  assertIgnoredByGit,
  createState,
  isLoopbackHost,
  loopbackTlsOptions,
  parseRedirectUri,
  promptForHostedCallbackCode,
  startAuthorizationServer,
  writeDotenvValues,
} from "./oauth.ts";
import { PROVIDERS, providerFor } from "./providers/index.ts";
import type {
  Provider,
  ProviderContext,
  ProviderResult,
} from "./providers/types.ts";

const DEFAULT_DOTENV_PATH = "~/.env";
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

export interface CliOptions {
  network?: string;
  /** Semantic key to value, from network-specific options. */
  values: Record<string, string>;
  /** Network-specific flags, kept until the network is known. */
  networkFlags: [string, string][];
  redirectUri?: string;
  scope?: string;
  dotenvPath?: string;
  /** Explicitly supplied Posthaste config file from --config. */
  configPath?: string;
  httpsKey?: string;
  httpsCert?: string;
  writeEnv: boolean;
  refreshExisting: boolean;
  fixPermissions: boolean;
  noOpen: boolean;
  timeoutMs: number;
  help: boolean;
  listNetworks: boolean;
}

const SWITCHES = {
  "--write-env": "writeEnv",
  "--refresh-existing": "refreshExisting",
  "--fix-permissions": "fixPermissions",
  "--no-open": "noOpen",
  "--help": "help",
  "-h": "help",
  "--list-networks": "listNetworks",
} as const;

/** Parse the command line. Network-specific flags are checked later. */
export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    values: {},
    networkFlags: [],
    writeEnv: false,
    refreshExisting: false,
    fixPermissions: false,
    noOpen: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    help: false,
    listNetworks: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    const value = (): string => {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith("--"))
        throw new Error(`${arg} needs a value.`);
      index += 1;
      return next;
    };

    if (arg in SWITCHES) {
      options[SWITCHES[arg as keyof typeof SWITCHES]] = true;
      continue;
    }

    switch (arg) {
      case "--network":
        options.network = value();
        break;
      case "--redirect-uri":
        options.redirectUri = value();
        break;
      case "--scope":
        options.scope = value();
        break;
      case "--dotenv":
        options.dotenvPath = value();
        break;
      case "--config":
        options.configPath = value();
        break;
      case "--https-key":
        options.httpsKey = value();
        break;
      case "--https-cert":
        options.httpsCert = value();
        break;
      case "--timeout-ms":
        options.timeoutMs = Number(value());
        break;
      default:
        if (!arg.startsWith("--")) throw new Error(`Unknown argument: ${arg}`);
        options.networkFlags.push([arg, value()]);
    }
  }

  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("--timeout-ms must be a positive number.");
  }

  return options;
}

/** Map network-specific flags to semantic keys for one provider. */
export function applyNetworkFlags(
  options: CliOptions,
  provider: Provider,
): void {
  for (const [flag, value] of options.networkFlags) {
    const option = provider.options.find(
      (candidate) => candidate.flag === flag,
    );

    if (!option) {
      const known = provider.options.map((candidate) => candidate.flag);
      throw new Error(
        `Unknown option for ${provider.id}: ${flag}.${known.length > 0 ? ` ${provider.label} options: ${known.join(", ")}.` : ""}`,
      );
    }

    options.values[option.key] = value;
  }
}

function printHelp(provider?: Provider): void {
  const networkOptions = (provider ? [provider] : Object.values(PROVIDERS))
    .map(
      (entry) =>
        `${entry.label} (--network ${entry.id}):\n${entry.options
          .map(
            (option) =>
              `  ${option.flag.padEnd(22)} ${option.description} Default: ${entry.envDefaults[option.key]}.`,
          )
          .join("\n")}`,
    )
    .join("\n\n");

  console.log(`
Create or refresh OAuth credentials for one Posthaste network.

Usage:
  node refresh-token.ts --network <name> --write-env
  node refresh-token.ts --network <name> --write-env --refresh-existing
  node refresh-token.ts --list-networks

Options:
  --network <name>       Required. One of: ${Object.keys(PROVIDERS).join(", ")}.
  --write-env            Required. Store the values in the dotenv file.
  --refresh-existing     Renew stored credentials without a browser, where
                         the network supports it.
  --redirect-uri <uri>   Redirect URI registered in the network app.
                         Default: the saved <NETWORK>_REDIRECT_URI, else the
                         network default. A loopback URI (127.0.0.1,
                         localhost, ::1) starts a local callback server; a
                         hosted https:// URI asks you to paste the callback
                         URL from the hosted page.
  --scope <scopes>       OAuth scopes, in the network's own format.
  --dotenv <path>        Dotenv file to read and update. Default: [paths].dotenv,
                         else ~/.env when the project sets
                         [credentials].use_global = true, else the project .env.
  --config <path>        Explicit Posthaste TOML file, applied above the project
                         config. The file must exist.
  --https-key <path>     Private key for an https loopback callback server.
  --https-cert <path>    Certificate for an https loopback callback server.
                         Default: a temporary self-signed certificate.
  --fix-permissions      chmod the dotenv file to 0600 before writing if needed.
  --no-open              Print the authorization URL instead of opening a browser.
  --timeout-ms <ms>      Loopback callback wait timeout. Default: ${DEFAULT_TIMEOUT_MS}
  --list-networks        List the supported networks.
  --help                 Show this help. With --network, show only its options.

Network options:
${networkOptions}

Security:
  - Tokens and authorization codes are never printed.
  - The OAuth state is generated per run and checked in both flows.
  - Hosted (non-loopback) redirect URIs must use https://.
  - The dotenv file must be private (0600) unless --fix-permissions is used.
`);
}

type RedirectSource = "option" | "saved" | "default";

/** Choose the redirect URI: option, then saved value, then network default. */
export function chooseRedirectUri(
  provider: Provider,
  option: string | undefined,
  saved: string | undefined,
): { uri: string; source: RedirectSource } {
  if (option) return { uri: option, source: "option" };
  if (saved) return { uri: saved, source: "saved" };
  return { uri: provider.defaultRedirectUri, source: "default" };
}

function missingKeys(
  keys: string[],
  context: ProviderContext,
  provider: Provider,
): string[] {
  return keys
    .filter((key) => !context.values[key])
    .map((key) => {
      const flag = provider.options.find((option) => option.key === key)?.flag;
      const hint = provider.requiredHint?.[key];
      return `${flag ? `${flag} or ` : ""}${context.envNames[key]}${hint ? ` (${hint})` : ""}`;
    });
}

async function browserFlow(
  provider: Provider,
  context: ProviderContext,
  options: CliOptions,
  runtimeConfig: ResolvedPosthasteConfig,
): Promise<ProviderResult> {
  const redirectUrl = parseRedirectUri(context.redirectUri);
  const hosted = !isLoopbackHost(redirectUrl.hostname);
  const state = createState(provider.id);
  const authorizationUrl = provider.authorizationUrl(context, state);
  let server: AuthorizationServer | undefined;

  if (!hosted) {
    server = startAuthorizationServer({
      redirectUrl,
      expectedState: state,
      timeoutMs: options.timeoutMs,
      label: provider.label,
      appSettingsUrl: provider.appSettingsUrl,
      tls: await loopbackTlsOptions(
        redirectUrl,
        options.httpsKey,
        options.httpsCert,
      ),
    });
    await server.ready;
  }

  if (options.noOpen) {
    console.log(
      `Open this ${provider.label} authorization URL in your browser:`,
    );
    console.log(authorizationUrl);
  } else {
    try {
      await openBrowser(authorizationUrl, runtimeConfig, provider.id);
    } catch (error) {
      server?.cancel();
      throw error;
    }
    console.log(`Opened ${provider.label} authorization in your browser.`);
  }

  const target = `${redirectUrl.origin}${redirectUrl.pathname}`;
  let code: string;

  if (server) {
    console.log(
      `Waiting for callback on ${target}. No tokens will be printed.`,
    );
    code = await server.code;
  } else {
    console.log(
      `After authorizing, ${provider.label} will redirect to ${target}. No tokens will be printed.`,
    );
    code = await promptForHostedCallbackCode(state, provider.label);
  }

  return provider.exchangeCode(context, code);
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const options = parseArgs(argv);

  if (options.listNetworks) {
    for (const provider of Object.values(PROVIDERS))
      console.log(
        `${provider.id}\t${provider.label}\t${provider.refresh ? "browser flow, --refresh-existing" : "browser flow"}`,
      );
    return;
  }

  if (options.help) {
    printHelp(options.network ? providerFor(options.network) : undefined);
    return;
  }

  if (!options.network) {
    throw new Error(
      `Missing --network. Supported networks: ${Object.keys(PROVIDERS).join(", ")}.`,
    );
  }

  const provider = providerFor(options.network);
  applyNetworkFlags(options, provider);

  if (!options.writeEnv) {
    throw new Error(
      `Refusing to request or refresh a ${provider.label} token without --write-env. Tokens are never printed, so choose explicit secure storage first.`,
    );
  }

  if (options.refreshExisting && !provider.refresh) {
    throw new Error(
      `${provider.label} has no --refresh-existing flow. ${provider.noRefreshReason ?? "Run the browser flow."}`,
    );
  }

  const runtimeConfig = await loadPosthasteConfig({
    ...(options.configPath !== undefined
      ? { explicitConfigPath: options.configPath }
      : {}),
    defaults: {
      paths: { dotenv: DEFAULT_DOTENV_PATH },
      networks: {
        [provider.id]: { enabled: true, env: provider.envDefaults },
      },
    },
    cli: options.dotenvPath
      ? { paths: { dotenv: options.dotenvPath } }
      : undefined,
    knownNetworks: POSTHASTE_SHARED_NETWORKS,
  });
  assertProjectSetup(runtimeConfig, `store ${provider.label} credentials`);
  await assertCredentialTrust(runtimeConfig, provider.id, provider.envDefaults);
  const dotenvPath = runtimeConfig.paths.dotenv;
  assertIgnoredByGit(dotenvPath);
  const credentials: Record<string, string | undefined> = {
    ...(await readDotenv(dotenvPath, {
      useGlobal: runtimeConfig.credentials.useGlobal === true,
    })),
    ...process.env,
  };
  const envNames: Record<string, string> = {};
  const values: Record<string, string | undefined> = {};

  for (const [key, fallback] of Object.entries(provider.envDefaults)) {
    envNames[key] = envNameFor(runtimeConfig, provider.id, key, fallback);
    values[key] = options.values[key] ?? credentials[envNames[key]];
  }

  const redirect = chooseRedirectUri(
    provider,
    options.redirectUri,
    values.redirect_uri,
  );
  const context: ProviderContext = {
    values,
    envNames,
    redirectUri: redirect.uri,
    scope: options.scope ?? provider.defaultScope(values),
  };
  const required = options.refreshExisting
    ? (provider.refresh?.required ?? [])
    : provider.required;
  const missing = missingKeys(required, context, provider);

  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.join(", ")}.${options.refreshExisting ? " Run the browser flow without --refresh-existing first." : ""}`,
    );
  }

  let result: ProviderResult;

  if (options.refreshExisting && provider.refresh) {
    result = await provider.refresh.run(context);
  } else {
    const sourceLabel = {
      option: "from --redirect-uri",
      saved: `saved in ${envNames.redirect_uri}`,
      default: "the default",
    }[redirect.source];
    console.log(
      `Redirect URI (${sourceLabel}): ${redirect.uri}. It must match a redirect URI of the ${provider.label} app exactly.`,
    );
    console.log(`Requested scopes: ${context.scope}.`);
    result = await browserFlow(provider, context, options, runtimeConfig);
  }

  const updates: Record<string, string> = {};
  const persisted: Record<string, string | undefined> = {
    ...Object.fromEntries(provider.persist.map((key) => [key, values[key]])),
    ...result.updates,
  };

  if (!options.refreshExisting && "redirect_uri" in envNames) {
    persisted.redirect_uri = redirect.uri;
  }

  for (const [key, value] of Object.entries(persisted)) {
    if (value !== undefined && value !== "") {
      updates[envNames[key] ?? key] = value;
    }
  }

  const written = await writeDotenvValues(
    dotenvPath,
    updates,
    options.fixPermissions,
  );

  console.log(`Stored ${provider.label} OAuth values in ${written}.`);
  console.log(`Updated keys: ${Object.keys(updates).join(", ")}.`);
  for (const line of result.summary) console.log(line);
  for (const line of result.warnings) console.error(`Warning: ${line}`);
}

if (import.meta.main)
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
