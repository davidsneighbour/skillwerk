#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  expandHomePath,
  loadDirectRuntimeConfig,
  printJson,
  readMessage,
  requireConfiguredEnvValue,
} from "./direct-api-utils.ts";
import { DISCORD_ENV, publishDiscord } from "./discord-api.ts";

const DEFAULT_DOTENV_PATH = "~/.env";

function printHelp(): void {
  console.log(`
Post to one Discord channel through its webhook. Mentions such as @everyone
stay plain text and notify nobody.

Usage:
  node post-discord.ts --message-file ./message.md
  node post-discord.ts --message-file ./message.md --image ./shot.png --image-alt "..."

Options:
  --message <text>       Message text to publish.
  --message-file <path>  File containing message text.
  --image <path>         Optional local image file to attach (png, jpg, gif, webp).
                         With an image, Discord shows no link preview.
  --image-alt <text>     Required when --image is used. Alt text for the image.
  --dotenv <path>        Dotenv path. Default: ${DEFAULT_DOTENV_PATH}.
  --config <path>        Explicit Posthaste TOML file, applied above the project config.
  --dry-run              Print JSON describing the post without publishing.
  --help                 Show this help text.
`);
}

async function postDiscord(): Promise<void> {
  const { values } = parseArgs({
    options: {
      message: { type: "string" },
      "message-file": { type: "string" },
      image: { type: "string" },
      "image-alt": { type: "string" },
      dotenv: { type: "string" },
      config: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    printHelp();
    return;
  }

  const cliConfig = {
    message: values.message,
    messageFile: values["message-file"],
    dotenvPath: values.dotenv ?? DEFAULT_DOTENV_PATH,
    explicitDotenvPath: values.dotenv !== undefined,
    configPath: values.config,
    dryRun: values["dry-run"],
  };
  const alt = values["image-alt"]?.trim();
  if (values.image && !alt)
    throw new Error("--image-alt is required when --image is used.");

  const message = await readMessage(cliConfig);
  const runtime = await loadDirectRuntimeConfig(cliConfig, "discord", {
    enabled: true,
    env: DISCORD_ENV,
  });

  if (cliConfig.dryRun) {
    printJson({
      network: "discord",
      dryRun: true,
      characters: [...message].length,
      image: values.image,
    });
    return;
  }

  const result = await publishDiscord({
    webhookUrl: requireConfiguredEnvValue(
      runtime.config,
      "discord",
      "webhook_url",
      DISCORD_ENV.webhook_url,
      runtime.dotenvValues,
    ),
    message,
    ...(values.image && alt
      ? {
          image: {
            data: await readFile(resolve(expandHomePath(values.image))),
            alt,
          },
        }
      : {}),
  });

  for (const warning of result.warnings) console.error(`Warning: ${warning}`);
  printJson(result);
}

if (import.meta.main)
  postDiscord().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
