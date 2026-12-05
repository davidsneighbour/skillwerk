import { reddit } from "./reddit.ts";
import { threads } from "./threads.ts";
import { tumblr } from "./tumblr.ts";
import type { Provider } from "./types.ts";

/**
 * Registered networks. To add one, write a provider module next to this
 * file, add it here, and add `references/<network>.md`.
 */
export const PROVIDERS: Readonly<Record<string, Provider>> = {
  reddit,
  threads,
  tumblr,
};

export function providerFor(network: string): Provider {
  const provider = PROVIDERS[network];

  if (!provider) {
    throw new Error(
      `Unknown network "${network}". Supported networks: ${Object.keys(PROVIDERS).join(", ")}.`,
    );
  }

  return provider;
}
