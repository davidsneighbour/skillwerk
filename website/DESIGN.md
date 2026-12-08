<!-- cspell:words Fraunces Shiki -->

# Skillwerk documentation design

## Direction

An old-time cabinet on parchment: warm paper surfaces, brown ink, quiet navigation, large type, and the existing collection artwork. This palette follows the owner's requested parchment direction. The documentation layout takes structural cues from Impeccable's left navigation, top navigation, reading area, and previous/next links. The visual design, components, copy, and assets are original to Skillwerk.

## Style system

The website uses Tailwind CSS 4 through its Vite plugin. `src/styles/site.css` is the only stylesheet. It defines the design tokens in `@theme`, and Tailwind generates a utility for each token, for example `bg-paper`, `text-muted`, or `border-line`. The theme contains only the Skillwerk palette, type scale, and breakpoints; the Tailwind default colours, font sizes, and breakpoints are removed.

Put styles in the first place that fits:

1. Utility classes in the markup, for layout and single-use components. When a component repeats the same classes, keep them in one string constant in the component frontmatter, or extract an Astro component such as `EntryLink`. Write complete class names: Tailwind finds classes by scanning the source, so it cannot see names that are assembled at runtime.
2. `@layer components` in `site.css`, for the few patterns that many pages use in their prose: `lead`, `intro-label`, `button`, `callout`, `table-wrap`, and `source-link`.
3. `@layer base` in `site.css`, for elements that pages write as plain HTML: headings, paragraphs, lists, inline code, code blocks, and tables. Tailwind's reset removes browser styles for these elements, and the base layer restores the Skillwerk styles.

Use theme tokens instead of colour values in the markup. Add a token when a new colour role is necessary. Arbitrary values, such as `text-[38px]`, are for single-use sizes only.

## Tokens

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

The type scale has no line heights, so text keeps the 1.65 body line height unless a class sets another one: `2xs` 12px, `xs` 13px, `sm` 14px, `md` 15px, `base` 17px, `lg` 19px, `xl` 20px, and `2xl` 21px.

The layout changes below three breakpoints: `sm` (480px), `md` (760px), and `lg` (1100px). The layout is desktop-first, so use the `max-*` variants, for example `max-md:hidden`. The mobile navigation script in `Docs.astro` uses the same `md` breakpoint.

Fraunces provides large headings (`font-serif`). Bricolage Grotesque provides body text, navigation, and controls (`font-sans`). Both use locally served Fontsource variable font packages. Use system monospace for commands (`font-mono`).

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

Four engraved scenes in `src/assets/flourishes/` decorate the space that pages leave empty. Each file is cropped to its figures on a transparent background. `src/components/PageFlourishes.astro` renders them at the end of every page, after the footer:

* `study-table.png` stands under the footer at the width of the layout. Its table runs off the bottom edge, so it sits on the bottom of the page. A short horizontal mask fades the cut ends of the table.
* `printing-press.png` and `phonograph.png` stand in the left and right page margins, on the same baseline as the table. They show only from 1600 pixels wide, where each margin has at least 276 pixels, and keep 48 pixels from the layout.

`gathering.png` fills the empty reading area on the 404 page. Its figures also appear in the study table, so the 404 page sets `table={false}` on the layout to leave out the table.

All flourishes are decorative: they have empty alternative text, and the page-end group is hidden from assistive technology. They render with Astro's `<Picture>` as AVIF with a WebP fallback. The page-end scenes load lazily, and the browser does not fetch the margin scenes on narrower screens.

## Logo placements

The top-left home link uses the canonical horizontal book-and-quill SVG with its uppercase lettering and flourish. It scales down on narrow screens to leave room for the navigation links. Each page ends its article with the canonical square logo, centred before previous/next navigation as a decorative end-mark. Both SVGs are imported from `.github/assets/images/skillwerk/brand/masters/`; the website does not maintain separate copies. The end-mark has empty alternative text and is hidden from assistive technology because it adds no new content. The browser favicon imports the kit's simplified book-and-quill app icon, using a parchment tile for visibility in light and dark browser tabs.

## Layout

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
