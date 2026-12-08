import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Machine-specific settings, such as the bind address, live in the
// Git-ignored .env.local. Existing environment variables take precedence.
const localEnv = fileURLToPath(new URL("./.env.local", import.meta.url));
if (existsSync(localEnv)) process.loadEnvFile(localEnv);

export default defineConfig({
  site: "https://skillwerk.dnbhub.xyz",
  output: "static",
  trailingSlash: "always",
  devToolbar: {
    enabled: false,
  },
  server: {
    // Dev and preview listen on this one address only.
    host: process.env.DOCS_HOST || "127.0.0.1",
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
