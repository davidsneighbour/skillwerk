<!-- cspell:words Fraunces dnbhub pkollitsch -->

# Skillwerk documentation website

Static Astro documentation published at `https://skillwerk.dnbhub.xyz` through the dedicated `skillwerk-docs` Netlify site.

## Local development

Use Node.js 26 and npm. The website is an npm workspace of the repository, and its dependencies are in the root `package-lock.json`. From the repository root:

```sh
npm ci
npm run docs:dev
```

The development server uses port 4321 by default. The development and preview servers listen on one address only: `127.0.0.1` by default. To serve on another single address, such as a LAN address, set `DOCS_HOST` in the Git-ignored `website/.env.local`:

```sh
DOCS_HOST=192.0.2.10
```

An existing `DOCS_HOST` environment variable takes precedence over the file. Do not commit machine-specific addresses.

To check and build:

```sh
npm run docs:check
npm run docs:build
npm run docs:preview
```

The production output is `website/dist/`. The website has its own pinned dependencies and lockfile. TypeScript 6 is used here because the Astro checker currently supports TypeScript 5 and 6; repository tooling keeps its existing TypeScript version.

## Content

`src/data/catalogue.ts` reads only direct public `collections/*/skills/*/SKILL.md` entry points at build time. Skill names, descriptions, and versions come from those files. Collection introductions and first-step guidance live in that catalogue alongside the navigation order. Collection handbooks are registered in `handbooks` in the same file, and their pages live in `src/pages/<collection>/`: currently Fettle and Posthaste. The other collections have only a configuration page, from `src/pages/[collection]/configuration.astro`. Every configuration page shows the full option list with `src/components/ConfigurationOptions.astro`, which reads `config/schemas/v1/<collection>.schema.json` at build time. To change the list, change the schema. Each guide needs an icon in `guideIcons` in `src/data/icons.ts`, keyed as `<collection>/<slug>`.

Installation instructions read the released version from `collections/<collection>/package.json` and link to the `<collection>/v<version>` release and its `<collection>.tar.gz` plugin archive. Release commits set that version together with the tag. A collection with `pluginOnly: true`, currently Fettle, shows only the plugin route, because the skills CLI cannot install it.

The skill references summarise metadata and link to the full source instructions on GitHub. They do not reproduce bundled operating instructions. Private configuration, credential files, voice profiles, and local workspaces are not content sources.

Collection banners, cards, and split cards use the artwork in `.github/assets/images/skillwerk/<collection>/`, registered in `src/data/artwork.ts` and rendered with `src/components/Artwork.astro`. Do not duplicate the original artwork into `public/`. Fontsource packages supply locally served Bricolage Grotesque and Fraunces fonts.

The installation guide, collection pages, and skill references share an optional installation ledger. Readers record packages, assistants, project or global scope, and project labels themselves. `src/components/InstallationLedger.astro` renders the form; `src/scripts/installation-ledger.ts` handles the browser interaction; `src/lib/installations.ts` validates the versioned `skillwerk.installations.v1` localStorage record. Nothing is sent to a server. It does not detect, install, or uninstall software. Clearing site data removes the ledger, and another origin or browser has a separate ledger. Malformed records require an explicit reset; storage failures preserve form input and show recovery guidance.

`npm run docs:check` runs focused frontmatter and ledger regression tests before the Astro check. Frontmatter uses a YAML parser so folded, literal, and quoted descriptions retain the source content.

Unsaved ledger input is kept in the current tab's sessionStorage as `skillwerk.installation-draft.v1`, including the original edit identity. Unrelated updates from another tab refresh the list without replacing the form. A changed or removed edit target requires an explicit save-as-new or discard choice. Switching rows with unsaved input requires confirmation. The last removed record is retained in `skillwerk.installation-undo.v1` until the next removal or the tab closes. If tab storage is unavailable, the form explains the limit and requests a browser navigation warning while unsaved input remains. Nothing is submitted to a server.

The skill index stores its filter in the `q` URL parameter. Typing is grouped into a history entry, and clearing the filter retains the previous search for Back. Reloading and back/forward navigation restore both the query and visible results.

Styles use Tailwind CSS 4 through the `@tailwindcss/vite` plugin in `astro.config.mjs`. `src/styles/site.css` holds the design tokens and the base and component layers. `DESIGN.md` explains where new styles go. Icons come from `@lucide/astro`, and brand logos from `simple-icons`; `src/data/icons.ts` assigns them.

## Netlify

The root `netlify.toml` selects `website/` as the base, runs the Astro check and static build, and publishes `dist/` relative to that base. Use a full checkout: catalogue generation needs the sibling `collections/` directory and repository artwork. The site needs no server adapter, API keys, or environment secrets.

### Deploy from the command line

The deployment task uses the installed Netlify CLI (verified with version 27.23.0). Sign in to the `patrick@davids-neighbour.com` account, or select that existing session:

```sh
netlify switch --email patrick@davids-neighbour.com
npm run docs:deploy
```

Run these commands from the repository root. `docs:deploy` checks the Astro source, builds the current documentation, and uploads only `website/dist/` as a production deployment. A failed check or build stops the upload. The task names the site ID explicitly, so it does not depend on an ignored machine-local site link.

* Site: `skillwerk-docs`
* Site ID: `3b1bba30-7642-4402-a304-99036cebfa52`
* Published URL: [Skillwerk documentation](https://skillwerk.dnbhub.xyz)
* Netlify URL: [Skillwerk on Netlify](https://skillwerk-docs.netlify.app)
* Dashboard: [Netlify site dashboard](https://app.netlify.com/projects/skillwerk-docs)

The task publishes the current working collection metadata, including local edits; review the worktree before deploying. It does not commit or push source files. Netlify authentication stays in the CLI's local account store and is never added to the repository.

The site belongs to the `pkollitsch` hosting account, which owns the existing `dnbhub.xyz` DNS zone. Its custom domain is `skillwerk.dnbhub.xyz`, also used for canonical links. The site currently uses manual CLI deployments; repository-triggered builds have not been connected.
