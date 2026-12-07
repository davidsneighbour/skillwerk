<!-- cspell:words wordmark wordmarks VTracer Fontsource Pantone -->

# Skillwerk logo kit

![Square and horizontal Skillwerk logos](preview/overview.png)

The selected identity uses an engraved open book and quill to represent skills as written instructions. The wordmark uses equal-height Roman capitals. Its tapered horizontal flourish and centred diamond remain beneath the lettering in every complete logo and standalone wordmark.

## Choose a file

| Use | File |
| --- | --- |
| Square cover, large avatar, or title panel | [Square logo](masters/skillwerk-square.svg) |
| Wide header or banner | [Horizontal logo](masters/skillwerk-horizontal.svg) |
| Book and quill without lettering | [Detailed symbol](masters/skillwerk-symbol.svg) |
| Standalone lettering with flourish | [Wordmark](masters/skillwerk-wordmark.svg) |
| Browser tab or compact icon | [Small-size symbol](masters/skillwerk-symbol-small.svg) |
| Layout comparison | [Overview](preview/overview.png) |
| Illustrative software contexts | [Presentation](preview/presentation.html) |

The horizontal logo places the book and quill on the left, with the name extending to the right. Both complete layouts use the same symbol and lettering paths. The small-size mark is a separate drawing with open pages, a bolder quill, and fewer details.

## Formats and variants

* `masters/` contains the five brown SVG masters. All visible logo elements are filled vector paths, with transparent openings and no live font dependency, embedded bitmap, filter, or stroke.
* `variants/` contains black and white versions of every master. Use white on the dark brown ink background.
* `digital/` contains transparent PNG exports. The square logo is 1,024 px wide, the horizontal logo and wordmark are 1,600 px wide, and the detailed symbol is 512 px wide.
* `digital/web/` contains the simplified SVG favicon, ICO, 16/32/48 px favicon PNGs, an Apple touch icon, app icons, a web manifest, and an example HTML head snippet. Review the example paths when integrating them into a website.
* `print/` contains vector PDFs of the square and horizontal logos. Their colours are RGB; request a printer's conversion and stock proof for production printing.
* `source/` retains the two AI-generated source images used to prepare the editable SVG artwork. The SVG masters are the authoritative deliverables.
* `preview/` contains the comparison artwork and illustrative presentation. The mockups show possible uses, rather than an implemented website change.

## Colour

| Role | HEX | RGB |
| --- | --- | --- |
| Brown ink | `#3d3024` | 61, 48, 36 |
| Parchment | `#f4ecdb` | 244, 236, 219 |
| Supporting brown | `#70451f` | 112, 69, 31 |

Use one ink colour for the logo. Parchment is a background, rather than a fill inside the transparent logo. Brown ink against parchment has a calculated contrast ratio of 10.85:1. No Pantone match or print colour proof has been specified.

## Size and spacing

Keep at least one capital letter's stem width clear around the visible logo. The SVG canvases include their intended internal spacing; do not move the wordmark, flourish, or symbol independently within a complete logo.

Use the detailed symbol at 64 px or larger. Start with a 256 px square logo, a 360 px horizontal logo, or a 220 px standalone wordmark. These are screen-use recommendations from the rendered size checks, rather than print production limits. The tips of the decorative rule become lighter at small sizes; retain the rule and diamond as drawn.

Below 64 px, use the separate simplified symbol. Its 16, 32, and 48 px exports preserve the silhouette while omitting the engraving. Keep the full lettering out of a favicon. Do not stretch the artwork, add shadows, put a new outline around it, or place the brown version on another dark background.

## Preparation and checks

The mark and lettering were generated separately from the selected visual direction, converted to one-colour contours with VTracer, and refined with a low-tolerance curve-smoothing pass. The two layouts were then composed from the same SVG paths. The wordmark is outlined artwork, rather than an installed font; the website can continue to use its Fontsource typography independently.

Checks include SVG structure, rendered shape and spacing, small-size previews, one-colour and reversed views, transparent PNG exports, PDF rendering, and web-icon file references. The detailed engraving and outlined lettering have more anchors than a simple geometric mark; that is retained in the large artwork, with a separate reduction for icons. The tapered rule has deliberately shallow edges. These are known complexity and angle warnings from the automated SVG audit, rather than hidden failures.

Trademark clearance has not been performed. The source images and resulting artwork should not be treated as evidence of exclusive trademark rights.
