<!-- cspell:words Fraunces -->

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

Fraunces provides large headings. Bricolage Grotesque provides body text, navigation, and controls. Both use locally served Fontsource variable font packages. Use system monospace for commands.

## Logo placements

The top-left home link uses the canonical horizontal book-and-quill SVG with its uppercase lettering and flourish. It scales down on narrow screens to leave room for the navigation links. Each page ends its article with the canonical square logo, centred before previous/next navigation as a decorative end-mark. Both SVGs are imported from `.github/assets/images/skillwerk/brand/masters/`; the website does not maintain separate copies. The end-mark has empty alternative text and is hidden from assistive technology because it adds no new content. The browser favicon imports the kit's simplified book-and-quill app icon, using a parchment tile for visibility in light and dark browser tabs.

## Layout

A sticky top bar sits over a left navigation rail and an independently sized reading column. The document scrolls normally; the sidebar has its own overflow for long collection lists. On small screens, a native disclosure replaces the persistent rail. A skip link leads to the main content. Previous and next links follow the handbook order at the bottom of each page.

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
