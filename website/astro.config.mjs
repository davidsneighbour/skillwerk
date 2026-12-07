import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://skillwerk.dnbhub.xyz",
  output: "static",
  trailingSlash: "always",
  devToolbar: {
    enabled: false,
  },
});
