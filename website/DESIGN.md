<!-- cspell:words Fraunces Shiki -->

# Skillwerk documentation design

## Direction

An old-time cabinet on parchment: warm paper surfaces, brown ink, quiet navigation, large type, and the existing collection artwork. This palette follows the owner's requested parchment direction. The documentation layout takes structural cues from Impeccable's left navigation, top navigation, reading area, and previous/next links. The visual design, components, copy, and assets are original to Skillwerk.

## Tokens

| Role | Value |
| --- | --- |
| Paper | `#f4ecdb` |
| Navigation surface | `#eae0ca` |
| Ink | `#3d3024` |
| Secondary text | `#6b5945` |
| Link and action | `#70451f` |
| Borders | `#cfbea0` |
| Scrollbar thumb | `#8b7252` |

Fraunces provides large headings. Bricolage Grotesque provides body text, navigation, and controls. Both use locally served Fontsource variable font packages. Use system monospace for commands.

## State badges

A skill with `metadata.state` in its `SKILL.md` shows a small pill badge after its name: in the skill lists and in the skill page heading. The `StateBadge` component renders it; a stable skill has no state and no badge. The text keeps a contrast ratio of at least 6:1 on the badge fill.

| State | Text | Fill | Border |
| --- | --- | --- | --- |
| Experimental (reddish) | `#8a2c1b` | `#f3d6ca` | `#c98a76` |
| Beta (yellowish) | `#674a00` | `#f1e2a4` | `#c4a650` |

## Code blocks

Use `src/components/CodeBlock.astro` for every code block. It renders at build time with Astro's Shiki `<Code>` component and the parchment theme in `src/components/code-highlighting.ts`; no highlighting script ships to the browser. Set `lang` to `bash` for shell commands, `toml` for configuration, or `command` for assistant slash commands. Every token colour keeps a contrast ratio of at least 4.5:1 on the code background.

## Scrollbars

Scrollbars use the standard `scrollbar-color` and `scrollbar-width` properties, with a `::-webkit-scrollbar` fallback for browsers that do not support them. The page uses a full-width scrollbar; the sidebar, code blocks, and tables use thin ones. The thumb keeps a contrast ratio of at least 3:1 on the paper.

## Collection artwork

Each collection has two crops with the subject centred: a 3:1 wide crop for banners and card headers, and a 4:5 portrait crop for the image half of a split card, such as the Posthaste introduction on the home page. The `Artwork` component renders them with Astro's `<Picture>` as AVIF with a WebP fallback, at several widths for `srcset`. It crops every width to the exact ratio, so a correct source file passes through unchanged.

Import only artwork that a page renders. Astro copies every imported image that it does not resize into the build unchanged, several megabytes each. The sized files for Fettle, Gallimaufry, and Posthaste are not usable yet: Fettle's are copies of Gallimaufry's, and the Gallimaufry and Posthaste crops repeat or stretch parts of the scene. Until new crops exist, these collections use their original images, cropped during the build.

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

The collection artwork carries the visual character. Keep other surfaces restrained. Use cards for choosing collections, and simple separated rows for skill references. Keep prose left aligned with a readable line length. Avoid animation that interferes with reading. Native navigation and content remain available without JavaScript; JavaScript only enhances the mobile navigation default and skill filtering.
