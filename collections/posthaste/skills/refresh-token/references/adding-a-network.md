# Adding a network

The helper splits the work in two parts. The shared core in `scripts/refresh-token.ts` and `scripts/oauth.ts` handles options, configuration, the redirect URI, the OAuth state, the loopback server, the hosted paste flow, and the private dotenv write. A provider module in `scripts/providers/` holds the network-specific parts: its endpoints, its credentials, and what it stores.

To add a network:

1. Add the network id to `POSTHASTE_SHARED_NETWORKS` in `skills/posthaste-config/resources/config.ts`, if it is not there yet.
2. Write `scripts/providers/<network>.ts` that exports a `Provider` (see `scripts/providers/types.ts`):
   * `envDefaults`: every semantic key the provider reads or stores, mapped to its default environment variable name. Include `redirect_uri`.
   * `options`: network-specific flags, each setting one semantic key.
   * `required` and `persist`: keys needed before the browser flow, and input keys stored again on success.
   * `defaultRedirectUri`: a loopback URI with an explicit port, or `HOSTED_CALLBACK_URI` when the network rejects loopback URIs.
   * `authorizationUrl` and `exchangeCode`. Add `refresh` only when the network can renew credentials without a browser; otherwise set `noRefreshReason`.
   * Return only semantic keys in `updates`, and never put a token value in `summary` or `warnings`.
3. Register the provider in `scripts/providers/index.ts`.
4. If it uses the hosted page, add its id and label to the `labels` map in `auth-site/callback.js`, then redeploy the site (see `auth-site/README.md`).
5. Write `references/<network>.md` with the app setup steps, values, scopes, and commands, and list it in `SKILL.md`.
6. Add tests to `scripts/refresh-token.test.ts`. The provider completeness test checks the key mappings.

Users can rename any stored variable through `[networks.<network>.env]` in the Posthaste configuration, for example `redirect_uri = "MY_TUMBLR_REDIRECT_URI"`. The helper never needs code changes for that.
