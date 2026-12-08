# My StatLine hoodie: print spec

Two prints on a dark hoodie: a large brand block on the back, and on the left chest a small logo
with the description and the website.
All text is converted to outlines, so no fonts are needed. Every file has a transparent background:
nothing outside the artwork prints.

![Mockup](mockup/statline-hoodie-mockup.png)

## Files

| Print | Final size | Vector | Raster (300 DPI, transparent) |
|---|---|---|---|
| Back | **12.00 × 11.95 in** | `back/statline-hoodie-back.svg`, `.pdf` | `back/statline-hoodie-back.png` (3600 × 3585 px) |
| Left chest | **4.00 × 1.49 in** | `front/statline-hoodie-chest.svg`, `.pdf` | `front/statline-hoodie-chest.png` (1200 × 446 px) |
| Logo mark (for reference) | 4.00 × 2.74 in | `logo/statline-logo-mark.svg`, `.pdf` | `logo/statline-logo-mark.png` |

The SVG and PDF files are true size (1 in = 1 in). The artwork has no background: the dark area
in the mockup is the garment.

## Placement

- **Back:** centered left to right. Top of the artwork **3 in below the back collar seam**. Print at
  12 in wide on sizes S–3XL. For XS and youth sizes, scale to 10 in wide.
- **Front:** left chest (the wearer's left). Top of the artwork **3–3.5 in below the front collar
  seam**, about 7 in down from the high point of the shoulder. The print is centered **4.5 in from
  the center front**, so it clears the drawstrings.

## Colors

Four flat spot colors: no gradients, halftones or transparency. The front uses three of them:
white, blue and orange.

| Use | Hex | Closest Pantone (approximate) |
|---|---|---|
| White: "My StatLine", "StatLine", "Your players.", tagline, URL, logo line | `#EEF2F9` | White ink |
| Blue: "Modern Sports Player Tracker" (back and front), "Every stat.", rule | `#4A86FF` | PMS 2727 C |
| Orange: "One feed.", logo dot, rule | `#FF6A2A` | PMS 165 C |
| Gray: description lines | `#8E9BB3` | PMS 7543 C |

The Pantone values are nearest matches to screen colors. Before a screen-print run, check them
against a physical swatch book. A white underbase is needed under all colors on a dark garment.

## Garment

**Dark navy** is closest to the site's background (`#0A1222`). One example is the Independent
Trading Co. SS4500 in Classic Navy. Black also works. Use a cotton-rich fleece (80/20 or better) so
the ink holds detail.

## Print method

- **Fewer than about 24 hoodies: DTG** (direct to garment). There are no screen setup fees, and it
  prints the small gray description text cleanly.
- **24 or more: screen print.** The design is already separated into 4 spot colors, plus a white
  underbase. The chest uses 3 colors. Screen printing gives brighter, more durable color on a
  dark garment.
- Smallest text: mystatline.com on the chest, with a cap height of about 0.15 in. On the back, the
  smallest text is the gray description lines, with a cap height of about 0.26 in.

## Front alternative

The chosen front is a left-chest block: the logo mark and "StatLine", with "Modern Sports Player
Tracker" and mystatline.com below. An alternative is the logo mark alone
(`logo/statline-logo-mark.svg`) at about 2.5 in wide on the left chest. It is quieter, and it
leaves the words to the back.

## Rebuilding

`source/build.py` creates every file here from the brand colors and the logo drawing in
`apps/web/components/Logo.tsx`. The font is Inter, under the SIL Open Font License. Setup steps are
at the top of the script.
