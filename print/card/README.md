# My StatLine promo trading card: print spec

A handout card for collectors: a mid-80s-style basketball card for the app, with a QR code on the
back that opens **https://mystatline.com/app** (App Store on iPhone/iPad, Google Play on Android,
the website everywhere else). All text is converted to outlines, so no fonts are needed.

![Preview](preview/statline-card-preview.png)

## Files

| Side | Vector (any size) | Raster (600 DPI) |
|---|---|---|
| Front (red/white/blue) | `front/statline-card-front-base.svg`, `.pdf` | `front/statline-card-front-base.png` |
| Back | `back/statline-card-back.svg`, `.pdf` | `back/statline-card-back.png` |

Send the printer the **PDFs**: one front plus the back. The regular back is numbered "No. 1".

### The 1/1 (one of one)

A single giveaway card: the same red/white/blue front with a small **1/1** serial stamped in gold in the bottom-right corner,
and the regular back. The 1/1 appears only on the front.

![1/1 preview](preview/statline-card-1of1-preview.png)

| Side | Print file | Foil plate |
|---|---|---|
| Front | `one-of-one/statline-card-1of1-front.pdf` | `one-of-one/statline-card-1of1-front-FOIL.pdf` |
| Back | `back/statline-card-back.pdf` (the regular back) | none |

- **Real gold foil (best):** send the print file plus its **FOIL** file. The foil file is black
  where the foil goes and white everywhere else, in the same position and size. Ask for gold hot
  foil (or "foil stamping"). The print files already show a gold gradient under the foil, so
  it still looks gold if the foil is slightly off register.
- **No foil:** print the main file on its own. The gold gradient prints as metallic-looking ink.
- It's a single card, so a digital printer that does foil on short runs works best, or a
  hand-made "1/1" in a magnetic one-touch holder.

## Size

| | Inches | mm | Pixels at 600 DPI |
|---|---|---|---|
| **Trim (finished card)** | **2.5 × 3.5** | 63.5 × 88.9 | 1500 × 2100 |
| File with bleed (1/8 in each side) | 2.75 × 3.75 | 69.85 × 95.25 | 1650 × 2250 |
| Safe area (keep text inside) | 2.25 × 3.25 | | |

- **Resolution:** upload the PDFs when the printer accepts them. They are vector (all text and art are outlines), so they stay sharp at any size. If the printer only takes images, use the 600 DPI PNGs (twice the usual 300 DPI).
- Standard trading card size: it fits penny sleeves, top loaders and 9-pocket pages.
- **Corners:** square (no corner rounding), like a 1986 Fleer card and nearly every sports card. Rounded corners read as a game or business card.
- **Borders:** thin, like the 1986 Fleer card: the front frame sits 0.06 in from the cut and the back panels 0.05 in. That is well clear of a normal cutting tolerance (about 1/32 in); the back footer line sits just outside the 1/8 in safe area on purpose.
- **Stock:** 14–16 pt (about 350 gsm) card stock. Matte or uncoated on the back so it looks
  like vintage card stock. Gloss or soft-touch on the front.
- **Color:** the files are RGB (sRGB). Most online card printers convert to CMYK themselves.
  If yours wants CMYK, have them convert, and ask for a proof: the orange (#FF6A2A) and blue
  (#2E86C9) shift the most.

## QR code

- Version 2, error correction M, 0.75 mm modules, with a white quiet zone. Navy on white for contrast.
- It decodes to `https://mystatline.com/app`. The build checks this every time it runs.
- The link redirects, so the printed cards keep working when the store links change: edit
  `apps/web/app/app/route.ts`, don't reprint.

## Rebuild

`source/build.py` makes every file here. See the top of that file for setup (Python venv with
fonttools, uharfbuzz, cairosvg, pillow, segno, zxing-cpp, and the Inter font from @fontsource/inter). The signature font, Mr Dafoe (SIL Open Font License), is in `source/fonts/` with its licence.
