/**
 * Contract between the shared refresh-token core and one social network.
 *
 * A provider names its credentials by semantic key (for example
 * `client_id`). The core maps each semantic key to an environment variable
 * name through `[networks.<id>.env]` in the Posthaste configuration, with
 * `envDefaults` as the fallback. Providers never read or write dotenv files.
 */

/** A command-line option that sets one semantic credential value. */
export interface ProviderOption {
  /** Command-line flag, for example `--client-id`. */
  flag: string;
  /** Semantic key that the flag sets, for example `client_id`. */
  key: string;
  /** One-line help text. */
  description: string;
}

/** Values that the core gives to a provider for one run. */
export interface ProviderContext {
  /** Semantic key to value: option, then process environment, then dotenv. */
  values: Record<string, string | undefined>;
  /** Semantic key to the environment variable name in use. */
  envNames: Record<string, string>;
  /** Redirect URI for the browser flow. */
  redirectUri: string;
  /** Scopes to request, in the provider's own format. */
  scope: string;
}

/** Outcome of a token exchange or refresh. */
export interface ProviderResult {
  /** Semantic key to the value to store. Undefined values are not stored. */
  updates: Record<string, string | undefined>;
  /** Safe summary lines. Never put token values here. */
  summary: string[];
  /** Safe warnings, printed to standard error. */
  warnings: string[];
}

export interface Provider {
  /** Network id as used by Posthaste configuration, for example `reddit`. */
  id: string;
  /** Display name, for example `Reddit`. */
  label: string;
  /** Where the user manages the app and its redirect URIs. */
  appSettingsUrl: string;
  /** Semantic key to default environment variable name. */
  envDefaults: Record<string, string>;
  /** Network-specific options that set semantic values. */
  options: ProviderOption[];
  /** Semantic keys that the browser flow needs before it starts. */
  required: string[];
  /** Extra hint for a missing required key. */
  requiredHint?: Partial<Record<string, string>>;
  /** Semantic keys copied from the inputs into the dotenv file on success. */
  persist: string[];
  /** Redirect URI when neither an option nor a saved value gives one. */
  defaultRedirectUri: string;
  /** Default scopes, which can depend on other values. */
  defaultScope(values: ProviderContext["values"]): string;
  /** Authorization URL that the user opens in the browser. */
  authorizationUrl(context: ProviderContext, state: string): string;
  /** Exchange an authorization code for stored credentials. */
  exchangeCode(context: ProviderContext, code: string): Promise<ProviderResult>;
  /**
   * Renew stored credentials without a browser. Leave it out when the
   * network has no such flow.
   */
  refresh?: {
    /** Semantic keys that the refresh needs. */
    required: string[];
    run(context: ProviderContext): Promise<ProviderResult>;
  };
  /** Shown when `--refresh-existing` is used and `refresh` is missing. */
  noRefreshReason?: string;
}
