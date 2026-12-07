<!-- cspell:words Fraunces dnbhub -->

# Skillwerk documentation website

Static Astro documentation for `https://skillwerk.dnbhub.xyz`. Netlify account setup, domain configuration, and production deployment remain with the site owner.

## Local development

Use Node.js 26 and npm. From the repository root:

```sh
npm --prefix website ci
npm run docs:dev
```

The development server uses port 4321 by default. To check and build:

```sh
npm run docs:check
npm run docs:build
npm run docs:preview
```

The production output is `website/dist/`. The website has its own pinned dependencies and lockfile. TypeScript 6 is used here because the Astro checker currently supports TypeScript 5 and 6; repository tooling keeps its existing TypeScript version.

## Content

`src/data/catalogue.ts` reads only direct public `collections/*/skills/*/SKILL.md` entry points at build time. Skill names, descriptions, and versions come from those files. Collection introductions and first-step guidance live in that catalogue alongside the navigation order. Posthaste walkthroughs live in `src/pages/posthaste/`.

The skill references summarise metadata and link to the full source instructions on GitHub. They do not reproduce bundled operating instructions. Private configuration, credential files, voice profiles, and local workspaces are not content sources.

Collection headers and cards import the existing images from `.github/assets/images/skillwerk/`. Astro generates optimised images; do not duplicate the original artwork into `public/`. Fontsource packages supply locally served Bricolage Grotesque and Fraunces fonts.

## Netlify

The root `netlify.toml` selects `website/` as the base, runs the Astro check and static build, and publishes `dist/` relative to that base. Use a full checkout: catalogue generation needs the sibling `collections/` directory and repository artwork. The site needs no server adapter, API keys, or environment secrets.

Connect this repository in Netlify, then assign `skillwerk.dnbhub.xyz` and complete the domain's DNS setup. Those external steps have not been performed. Local builds use the intended production URL for canonical links.
