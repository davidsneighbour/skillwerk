---
version: alpha
name: Skillwerk documentation
description: Parchment, brown ink, Victorian collection artwork and restrained documentation.
colors:
  primary: "{colors.accent}"
  white: "#fff"
  ink: "#3d3024"
  muted: "#6b5945"
  paper: "#f4ecdb"
  card: "#faf4e7"
  sidebar: "#eae0ca"
  wash: "#e9dcc0"
  code: "#e9ddc4"
  line: "#cfbea0"
  line-hover: "#957747"
  line-input: "#a58c65"
  line-callout: "#a58a5c"
  accent: "#70451f"
  accent-dark: "#513316"
  focus: "#87552b"
  thumb: "#8b7252"
  thumb-hover: "#87552b"
  nav: "#594733"
  nav-count: "#776048"
  nav-hover: "#e2d3b6"
  nav-current: "#ddcba7"
  nav-current-text: "#513517"
  collection: "#8b7252"
  collection-posthaste: "#925a4b"
  collection-gallimaufry: "#94713d"
  collection-idiolect: "#69774a"
  collection-fettle: "#62745c"
  experimental: "#8a2c1b"
  experimental-fill: "#f3d6ca"
  experimental-line: "#c98a76"
  beta: "#674a00"
  beta-fill: "#f1e2a4"
  beta-line: "#c4a650"
typography:
  body:
    fontFamily: Bricolage Grotesque Variable
    fontSize: 17px
    lineHeight: 1.65
  heading:
    fontFamily: Fraunces Variable
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: -0.045em
  command:
    fontFamily: ui-monospace
    fontSize: 14px
    lineHeight: 1.8
  heading-small:
    fontFamily: Bricolage Grotesque Variable
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.025em
spacing:
  paragraph-after: 22px
  heading-before: 60px
  heading-after: 20px
  layout-gutter: 56px
  compact-layout-gutter: 32px
  table-cell: 16px
rounded:
  card: 10px
  code-block: 8px
  inline-code: 4px
  button: 7px
motion:
  theatre-plane:
    duration: 240ms
    delay: 0ms
    timingFunction: ease-out
components:
  page:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
  introduction:
    textColor: "{colors.muted}"
  navigation-link:
    textColor: "{colors.nav}"
  navigation-link-hover:
    backgroundColor: "{colors.nav-hover}"
    textColor: "{colors.nav}"
  navigation-link-current:
    backgroundColor: "{colors.nav-current}"
    textColor: "{colors.nav-current-text}"
  theatre:
    backgroundColor: "{colors.wash}"
    rounded: "{rounded.card}"
  inline-code:
    backgroundColor: "{colors.code}"
    rounded: "{rounded.inline-code}"
  button:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
  button-hover:
    backgroundColor: "{colors.accent-dark}"
    textColor: "{colors.white}"
  code-block:
    backgroundColor: "{colors.sidebar}"
    rounded: "{rounded.code-block}"
    typography: "{typography.command}"
  experimental-badge:
    textColor: "{colors.experimental}"
    backgroundColor: "{colors.experimental-fill}"
  beta-badge:
    textColor: "{colors.beta}"
    backgroundColor: "{colors.beta-fill}"
---

<!-- cspell:words Fraunces Shiki -->

# Skillwerk documentation design

## Overview

An old-time cabinet on parchment: warm paper surfaces, brown ink, quiet navigation, large type, and the existing collection artwork. This palette follows the owner's requested parchment direction. The documentation layout takes structural cues from Impeccable's left navigation, top navigation, reading area, and previous/next links. The visual design, components, copy, and assets are original to Skillwerk.

## Colors

| Role | Token | Value |
| --- | --- | --- |
| Paper | `paper` | `#f4ecdb` |
| Navigation surface | `sidebar` | `#eae0ca` |
| Card and input surface | `card` | `#faf4e7` |
| Featured surface | `wash` | `#e9dcc0` |
| Ink | `ink` | `#3d3024` |
| Secondary text | `muted` | `#6b5945` |
| Link and action | `accent` | `#70451f` |
| Borders | `line` | `#cfbea0` |
| Scrollbar thumb | `thumb` | `#8b7252` |
| Focus outline | `focus` | `#87552b` |

The theme also defines tokens for navigation states (`nav-*`), border variants (`line-*`), inline code (`code`), collection icon colours (`collection-*`), and state badges.

The accent is the primary action colour; ink remains the main text colour. The structured palette mirrors the CSS theme.

## Typography

The type scale has no line heights, so text keeps the 1.65 body line height unless a class sets another one: `2xs` 12px, `xs` 13px, `sm` 14px, `md` 15px, `base` 17px, `lg` 19px, `xl` 20px, and `2xl` 21px.

Fraunces provides large headings (`font-serif`). Bricolage Grotesque provides body text, navigation, and controls (`font-sans`). Both use locally served Fontsource variable font packages. Use system monospace for commands (`font-mono`).

The CSS uses responsive clamp sizes for the two largest headings; retain these in the implementation instead of choosing a fixed size for those roles.

## Layout

The layout changes below three breakpoints: `sm` (480px), `md` (760px), and `lg` (1100px). The layout is desktop-first, so use the `max-*` variants, for example `max-md:hidden`. The mobile navigation script in `Docs.astro` uses the same `md` breakpoint.

A sticky top bar sits over a left navigation rail and a reading column. The rail sits directly next to the reading column, and the two are centred together; the top bar aligns its logo and links to the same width. The reading column is 60ch wide (about 660 pixels at the 17-pixel body size), which keeps lines readable. Wide content, such as long commands and tables, scrolls inside its own box. The document scrolls normally; the sidebar has its own overflow for long collection lists. On a collection overview, skill, or guide page, the rail marks that collection as current and shows its sub-navigation directly below the collection list: the Posthaste handbook and skills for Posthaste, and the skill list for the other collections. Pages outside a collection show no sub-navigation. On small screens, a native disclosure replaces the persistent rail. A skip link leads to the main content. Previous and next links follow the handbook order at the bottom of each page.

```text
+-------------------------------------------------------+
| Skillwerk                 Documentation  Index  GitHub |
+------------------+------------------------------------+
| Start here       | Breadcrumb                         |
| Collections      | Large heading                      |
| Posthaste guides | Introduction and collection image  |
| Current skills   | Reading area                       |
|                  | Previous                 Next      |
+------------------+------------------------------------+
```

The collection artwork carries the visual character. Keep other surfaces restrained. Use cards for choosing collections, and simple separated rows for skill references. Keep prose left aligned with a readable line length. Avoid animation that interferes with reading. Native navigation and content remain available without JavaScript; JavaScript enhances the mobile navigation default and skill filtering, and enables the optional browser-local installation ledger.

<!-- markdownlint-disable-next-line dnb-title-case-style -->
## Elevation & Depth

The documented surfaces use paper, borders and contrasting fills rather than a shadow scale. The paper-theatre artwork uses overlapping planes for depth; it is not a general UI elevation system.

## Shapes

Use the 10px card radius from the CSS theme, 8px code block corners, 4px inline code corners and 7px button corners. State badges are pills. See the component and base styles in `src/styles/site.css`.

<!-- markdownlint-disable-next-line dnb-title-case-style -->
## Motion & Micro-interaction

The paper theatre is the deliberate exception to the generally static reading experience. Its plane transforms use a 240ms ease-out transition with no delay. The optional automatic motion is a JavaScript-driven 8500ms cycle, not a CSS transition token. It is disabled by default. Reduced motion stops all movement and removes transitions, including when the preference changes during use. The complete still scene remains available without JavaScript. Do not introduce movement that interferes with reading. See the paper-theatre section below.

<!-- markdownlint-disable-next-line dnb-title-case-style -->
## Voice & Content Strategy

Preserve the Victorian character and canonical collection names while keeping technical instructions clear for beginners and experienced readers. Use the documented public skill identifiers verbatim, rather than inventing new names. Keep setup guidance practical and distinguish user-recorded installation ledger entries from verified installations. See `PRODUCT.md` for existing editorial commitments. The installation ledger uses direct action labels and an empty state that explains how to add a record. No project-wide date or numeric copy standard is established here.

## Components

Use the existing shared button, callout, code block, state badge and navigation components. Their token values and usage guidance are recorded in the relevant custom sections below.

<!-- markdownlint-disable-next-line dnb-title-case-style -->
## Do's and Don'ts

Use theme tokens instead of hard-coded colour values in markup. Preserve the canonical collection artwork and book-and-quill brand assets. Keep prose readable, preserve accessible names for controls, and avoid motion that disrupts reading.

## Style system

The website uses Tailwind CSS 4 through its Vite plugin. `src/styles/site.css` is the only stylesheet. It defines the design tokens in `@theme`, and Tailwind generates a utility for each token, for example `bg-paper`, `text-muted`, or `border-line`. The theme contains only the Skillwerk palette, type scale, and breakpoints; the Tailwind default colours, font sizes, and breakpoints are removed.

Put styles in the first place that fits:

1. Utility classes in the markup, for layout and single-use components. When a component repeats the same classes, keep them in one string constant in the component frontmatter, or extract an Astro component such as `EntryLink`. Write complete class names: Tailwind finds classes by scanning the source, so it cannot see names that are assembled at runtime.
2. `@layer components` in `site.css`, for the few patterns that many pages use in their prose: `lead`, `intro-label`, `button`, `callout`, `table-wrap`, and `source-link`.
3. `@layer base` in `site.css`, for elements that pages write as plain HTML: headings, paragraphs, lists, inline code, code blocks, and tables. Tailwind's reset removes browser styles for these elements, and the base layer restores the Skillwerk styles.

Use theme tokens instead of colour values in the markup. Add a token when a new colour role is necessary. Arbitrary values, such as `text-[38px]`, are for single-use sizes only.

## State badges

A skill with `metadata.state` in its `SKILL.md` shows a small pill badge after its name: in the skill lists and in the skill page heading. The `StateBadge` component renders it with the `experimental-*` and `beta-*` tokens; a stable skill has no state and no badge. The text keeps a contrast ratio of at least 6:1 on the badge fill.

| State | Text | Fill | Border |
| --- | --- | --- | --- |
| Experimental (reddish) | `#8a2c1b` | `#f3d6ca` | `#c98a76` |
| Beta (yellowish) | `#674a00` | `#f1e2a4` | `#c4a650` |

## Code blocks

Use `src/components/CodeBlock.astro` for every code block. It renders at build time with Astro's Shiki `<Code>` component and the parchment theme in `src/components/code-highlighting.ts`; no highlighting script ships to the browser. Set `lang` to `bash` for shell commands, `toml` for configuration, or `command` for assistant slash commands. Every token colour keeps a contrast ratio of at least 4.5:1 on the code background.

## Scrollbars

Scrollbars use the standard `scrollbar-color` and `scrollbar-width` properties, with a `::-webkit-scrollbar` fallback for browsers that do not support them. The page uses a full-width scrollbar; the sidebar, code blocks, and tables use thin ones from the custom `scrollbar-thin` utility. The thumb keeps a contrast ratio of at least 3:1 on the paper.

## Icons

Menu items use [Lucide](https://lucide.dev) icons from `@lucide/astro`. Brand logos, such as GitHub, use [Simple Icons](https://simpleicons.org) through the `BrandIcon` component. Import each Lucide icon from its own module, for example `@lucide/astro/icons/book-open`. `src/data/icons.ts` maps pages, collections, and Posthaste guides to their icons. A destination has the same icon in every menu.

Menu icons are 16 pixels with a stroke width of 1.75. They are decorative: the label carries the meaning, and both components set `aria-hidden="true"`. Do not use an icon without a visible label or an accessible name. Icons use `currentColor`, except collection icons, which use the collection colour (`collection-*` tokens). Sidebar icons align with the first line of a wrapped label. The top bar hides its icons below the `sm` breakpoint, where the links need the space. Skill lists have no icons: one repeated icon on every row adds no information.

## Collection artwork

Each collection has two crops with the subject centred: a 3:1 wide crop for banners and card headers, and a 4:5 portrait crop for the image half of a split card, such as the Posthaste introduction on the home page. The `Artwork` component renders them with Astro's `<Picture>` as AVIF with a WebP fallback, at several widths for `srcset`. It crops every width to the exact ratio, so a correct source file passes through unchanged.

Import only artwork that a page renders. Astro copies every imported image that it does not resize into the build unchanged, several megabytes each. The sized files for Fettle, Gallimaufry, and Posthaste are not usable yet: Fettle's are copies of Gallimaufry's, and the Gallimaufry and Posthaste crops repeat or stretch parts of the scene. Until new crops exist, these collections use their original images, cropped during the build.

## Page flourishes

Two engraved scenes in `src/assets/flourishes/` decorate the space that pages leave empty. Each file is cropped to its figures on a transparent background.

`study-table.png` stands under the footer on every page, at the width of the layout. `src/components/PageFlourishes.astro` renders it. Its table runs off the bottom edge, so it sits on the bottom of the page. A short horizontal mask fades the cut ends of the table.

`gathering.png` fills the empty reading area on the 404 page. Its figures also appear in the study table, so the 404 page sets `table={false}` on the layout to leave out the table.

Both flourishes are decorative: they have empty alternative text, and the study table is hidden from assistive technology. They render with Astro's `<Picture>` as AVIF with a WebP fallback. The study table loads lazily.

Do not put scenes in the side margins of wide screens yet. Earlier printing press and phonograph scenes there did not look good enough and were removed; their crops remain in the Git history of commit `cf2bcae`.

## Logo placements

The top-left home link uses the canonical horizontal book-and-quill SVG with its uppercase lettering and flourish. It scales down on narrow screens to leave room for the navigation links. Each page ends its article with the canonical square logo, centred before previous/next navigation as a decorative end-mark. Both SVGs are imported from `.github/assets/images/skillwerk/brand/masters/`; the website does not maintain separate copies. The end-mark has empty alternative text and is hidden from assistive technology because it adds no new content. The browser favicon imports the kit's simplified book-and-quill app icon, using a parchment tile for visibility in light and dark browser tabs.

## Paper-theatre header

The home page places a five-plane Victorian paper theatre above the introduction, inside the existing reading column. Text and links stay outside the image. The layers use a 1672:941 coordinate system; the header crops its lower 66 pixels to match the preserved table cutout, giving the visible scene a 1672:875 ratio at every viewport width. The footer flourish is unchanged.

`src/components/PaperTheatre.astro` assembles the scene from named assets. The supplied HTML prototype was inspected in the earlier chat, but its file was no longer available when implementation resumed. This version recomposes the surviving cropped cutouts rather than embedding or copying that HTML. The factory background comes from the supplied generated architecture PNG; the printing press and phonograph are recovered unchanged from the artwork introduced in commit cf2bcaee72f1. The gathering image is a full-stage 1672:941 cutout of the council scene, which replaced the earlier, smaller gathering flourish; the 404 page uses the same file. The study-table image reuses the existing flourish asset without duplicating or editing it.

| Order, back to front | Asset under `src/assets/` | Relative motion | Placement |
| --- | --- | --- | --- |
| 1 | `paper-theatre/factory-architecture.png` | 0 | Stationary hall, full stage |
| 2 | `flourishes/gathering.png` | 0.12 | Centre, 80% of the stage width, behind the press and phonograph |
| 3 | `paper-theatre/printing-press.png` | 0.24 | Left edge, full height |
| 4 | `paper-theatre/phonograph.png` | 0.27 | Upper right |
| 5 | `flourishes/study-table.png` | 1 | Full width, 66 pixels above the stage bottom |

The default depth is 20%, recorded as `data-depth="20"`. It scales the prototype's maximum travel of 2.5% of the stage width, so the front plane moves at most 0.5% of that width horizontally and 0.16% vertically. Every plane has the prototype's 1.065 scale to cover the edges. Generated cutouts repeat some figures; the subtle movement limits visible seams.

Pointer motion responds only to a mouse on a device with a fine pointer and hover. The keyboard-accessible Automatic motion toggle is off by default and also works on touch screens. It uses the prototype's 8.5-second cycle, horizontal sine movement, and vertical cosine movement at 35% amplitude, with the same 20% depth. Its pressed state indicates whether automatic motion is running; pressing it again stops and centres the scene. Moving the pointer does not interrupt automatic motion. Leaving or cancelling resets pointer motion only. Resizing, scrolling the scene out of view, hiding the document, changing pointer capability, or changing the motion preference stops all motion and resets the toggle. Reduced motion disables the toggle, movement, and transitions, including a live preference change. Frames run only during automatic motion or after a pointer move. Without JavaScript, the complete still scene remains visible and the inactive toggle stays hidden. Only the decorative scene is hidden from assistive technology; the button remains accessible.

Astro builds responsive AVIF images with WebP fallbacks. Dimensions and the stage aspect ratio reserve space before loading. Header images load eagerly, with high priority only for the background. These assets are rendered only on the home page, and no client framework or new dependency is required.
