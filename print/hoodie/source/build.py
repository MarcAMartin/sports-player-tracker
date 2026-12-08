"""Builds the StatLine hoodie print files and the mockup in print/hoodie/.

Text is shaped with HarfBuzz (so kerning matches a browser) and written as outlines, so the
SVG/PDF/PNG files need no fonts. The font is Inter (SIL Open Font License), the open font in the
website's font stack; get its static WOFF files from the @fontsource/inter npm package.

    python -m venv venv && ./venv/bin/pip install fonttools brotli uharfbuzz cairosvg pillow
    npm pack @fontsource/inter && tar xzf fontsource-inter-*.tgz      # -> package/files/
    INTER_DIR=package/files DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib ./venv/bin/python build.py

cairosvg needs the cairo library (brew install cairo).
"""

import io
import os
from pathlib import Path

import cairosvg
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

OUT = Path(__file__).resolve().parent.parent
INTER = Path(os.environ.get("INTER_DIR", "package/files"))

# Colors from apps/web/app/globals.css (dark theme) and the logo (components/Logo.tsx).
TEXT = "#EEF2F9"
BLUE = "#4A86FF"
ORANGE = "#FF6A2A"
MUTED = "#8E9BB3"
CREAM = "#F7F2E8"


class Font:
    def __init__(self, weight):
        tt = TTFont(INTER / f"inter-latin-{weight}-normal.woff")
        tt.flavor = None
        buf = io.BytesIO()
        tt.save(buf)
        self.tt = TTFont(io.BytesIO(buf.getvalue()))
        self.glyphs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder()
        self.upem = self.tt["head"].unitsPerEm
        self.hb = hb.Font(hb.Face(hb.Blob(buf.getvalue())))

    def run(self, text, size, tracking=0.0):
        """Glyph names with pen positions, and the width (CSS letter-spacing, no trailing space)."""
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(self.hb, buf, {"kern": True, "liga": True})
        s = size / self.upem
        out, x = [], 0.0
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            out.append((self.order[info.codepoint], x + pos.x_offset * s, pos.y_offset * s))
            x += pos.x_advance * s + tracking * size
        return out, x - tracking * size

    def width(self, text, size, tracking=0.0):
        return self.run(text, size, tracking)[1]

    def path(self, text, size, x, y, tracking=0.0, anchor="start"):
        glyphs, w = self.run(text, size, tracking)
        if anchor == "middle":
            x -= w / 2
        elif anchor == "end":
            x -= w
        s = size / self.upem
        pen = SVGPathPen(self.glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
        for name, gx, gy in glyphs:
            self.glyphs[name].draw(TransformPen(pen, (s, 0, 0, -s, x + gx, y - gy)))
        return pen.getCommands(), w


W600, W700, W800 = Font(600), Font(700), Font(800)

# Inter's cap height and x-height, as a share of the font size.
CAP = W800.tt["OS/2"].sCapHeight / W800.upem


# The mark's ink box in the logo's 2000-unit drawing (line 190 wide with round ends, dot r=200).
MARK_X0, MARK_Y0, MARK_W, MARK_H = 296, 455, 1466, 1006


def mark(x, y, h, line=TEXT):
    """The StatLine logo mark (the line rising to the orange dot, as in components/Logo.tsx with
    tile={false}), with its ink box's top-left at (x, y) and the given height."""
    k = h / MARK_H
    return (
        f'<g transform="translate({x - MARK_X0 * k:.2f} {y - MARK_Y0 * k:.2f}) scale({k:.6f})">'
        f'<path d="M391 1366L752 1009L1026 1201L1563 655" fill="none" stroke="{line}" '
        'stroke-width="190" stroke-linecap="round" stroke-linejoin="round"/>'
        f'<circle cx="1562" cy="655" r="200" fill="{ORANGE}"/></g>'
    )


def mark_width(h):
    return h * MARK_W / MARK_H


def svg_doc(w_in, h_in, body, title):
    """An SVG whose user unit is 1/100 inch, so the print size is exact."""
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w_in:.3f}in" height="{h_in:.3f}in" '
        f'viewBox="0 0 {w_in * 100:.1f} {h_in * 100:.1f}">\n<title>{title}</title>\n{body}\n</svg>\n'
    )


def p(d, fill):
    return f'<path fill="{fill}" d="{d}"/>'


# ---------- back: the hero brand block, centered, 12 in wide


def back_art():
    """Returns (svg body, width, height) in 1/100 inch, before fitting to the print box."""
    W = 1200
    out = []
    y = 0

    # Lockup row, as in the hero: the logo mark, then "My StatLine" over the blue subtitle
    # (the subtitle at the site's 1rem : 1.9rem), sized so the row spans 86% of the width.
    def row_at(word):
        sub = 0.526 * word
        block = CAP * word + 0.32 * word + CAP * sub  # name, gap, subtitle (cap heights)
        mh = 1.05 * block
        gap = 0.38 * word
        text_w = max(W700.width("My StatLine", word, -0.03), W600.width("Modern Sports Player Tracker", sub))
        return sub, block, mh, gap, mark_width(mh) + gap + text_w

    word = 0.86 * W / row_at(1)[4]
    sub, block, mh, gap, row = row_at(word)
    x0 = (W - row) / 2
    out.append(mark(x0, y + (block - mh) / 2, mh))
    tx = x0 + mark_width(mh) + gap
    d, _ = W700.path("My StatLine", word, tx, y + CAP * word, -0.03)
    out.append(p(d, TEXT))
    d, _ = W600.path("Modern Sports Player Tracker", sub, tx, y + block)
    out.append(p(d, BLUE))
    y += max(block, mh)

    # Headline, one phrase per line, the widest line spanning the full width.
    lines = [("Your players.", TEXT), ("Every stat.", BLUE), ("One feed.", ORANGE)]
    hs = W / max(W800.width(t, 1, -0.04) for t, _ in lines)
    lead = 1.04 * hs
    y += 0.42 * hs  # space above, then the first cap line
    for i, (t, c) in enumerate(lines):
        base = y + CAP * hs + i * lead
        d, _ = W800.path(t, hs, W / 2, base, -0.04, "middle")
        out.append(p(d, c))
    y = y + CAP * hs + 2 * lead  # baseline of "One feed."

    # Tagline in white, then the muted description on two lines.
    tag = "For Card Collectors, Fantasy Owners and Sports Fans"
    ts = 0.94 * W / W600.width(tag, 1, -0.01)
    y += 0.30 * hs + CAP * ts + 0.25 * hs  # clear the descenders of "feed", then a gap
    d, _ = W600.path(tag, ts, W / 2, y, -0.01, "middle")
    out.append(p(d, TEXT))

    body = ["Live scores, game logs, next games and season-vs-career", "radar charts for the athletes you follow."]
    bs = 0.80 * ts
    y += 0.75 * ts
    for line in body:
        y += 1.45 * bs
        d, _ = W600.path(line, bs, W / 2, y, 0, "middle")
        out.append(p(d, MUTED))

    # A short rule in the brand colors, then the URL.
    y += 1.05 * bs
    rw, rh = 220, 10
    out.append(f'<rect x="{W / 2 - rw / 2:.2f}" y="{y:.2f}" width="{rw / 2:.2f}" height="{rh}" fill="{BLUE}"/>')
    out.append(f'<rect x="{W / 2:.2f}" y="{y:.2f}" width="{rw / 2:.2f}" height="{rh}" fill="{ORANGE}"/>')
    us = 1.25 * ts
    y += rh + 0.9 * us + CAP * us - 0.5 * us
    d, _ = W700.path("mystatline.com", us, W / 2, y, 0.02, "middle")
    out.append(p(d, TEXT))
    h = y + 0.30 * us  # room for the descender of the "y"
    return "\n".join(out), W, h


# ---------- front: left-chest lockup, logo mark + "StatLine", the description and the URL


def chest_art():
    out = []
    size = 100
    cap = CAP * size
    mh = 1.3 * cap
    gap = 0.26 * size
    out.append(mark(0, 0, mh))
    d, ww = W800.path("StatLine", size, mark_width(mh) + gap, (mh + cap) / 2, -0.03)
    out.append(p(d, TEXT))
    w = mark_width(mh) + gap + ww

    # The description in blue, spanning the lockup's width, then the URL. Left-aligned.
    desc = "Modern Sports Player Tracker"
    ds = w / W600.width(desc, 1)
    y = mh + 0.42 * cap + CAP * ds
    d, _ = W600.path(desc, ds, 0, y)
    out.append(p(d, BLUE))
    us = 0.78 * ds
    y += 0.62 * ds + CAP * us
    d, _ = W700.path("mystatline.com", us, 0, y, 0.02)
    out.append(p(d, TEXT))
    return "\n".join(out), w, y + 0.24 * us  # room for the descender of the "y"


def fit(body, w, h, box_w, box_h=None):
    """Scale art (1/100 in units) to box_w inches wide, or less if box_h is the limit."""
    k = box_w * 100 / w
    if box_h and h * k > box_h * 100:
        k = box_h * 100 / h
    return f'<g transform="scale({k:.6f})">\n{body}\n</g>', w * k / 100, h * k / 100


def export(svg, stem):
    svg_path = stem.with_suffix(".svg")
    svg_path.write_text(svg)
    cairosvg.svg2pdf(bytestring=svg.encode(), write_to=str(stem.with_suffix(".pdf")))
    png = stem.with_suffix(".png")
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(png), dpi=300)
    with Image.open(png) as im:
        im.load()
        im.save(png, dpi=(300, 300))
        return im.size


def main():
    sizes = {}
    (OUT / "back").mkdir(exist_ok=True)
    (OUT / "front").mkdir(exist_ok=True)
    (OUT / "logo").mkdir(exist_ok=True)
    (OUT / "mockup").mkdir(exist_ok=True)

    body, w, h = back_art()
    g, bw, bh = fit(body, w, h, 12, 14)
    back_svg = svg_doc(bw, bh, g, "My StatLine hoodie, back print")
    sizes["back"] = (bw, bh, export(back_svg, OUT / "back" / "statline-hoodie-back"))

    body, w, h = chest_art()
    g, cw, ch = fit(body, w, h, 4)
    chest_svg = svg_doc(cw, ch, g, "StatLine hoodie, left chest print")
    sizes["chest"] = (cw, ch, export(chest_svg, OUT / "front" / "statline-hoodie-chest"))

    logo_svg = svg_doc(4, 4 * MARK_H / MARK_W, mark(0, 0, 400 * MARK_H / MARK_W), "StatLine logo mark")
    sizes["logo"] = (4, 4 * MARK_H / MARK_W, export(logo_svg, OUT / "logo" / "statline-logo-mark"))

    mock = mockup(back_svg, chest_svg, (bw, bh), (cw, ch))
    (OUT / "mockup" / "statline-hoodie-mockup.svg").write_text(mock)
    cairosvg.svg2png(bytestring=mock.encode(), write_to=str(OUT / "mockup" / "statline-hoodie-mockup.png"), scale=2)

    for k, (w_in, h_in, px) in sizes.items():
        print(f"{k}: {w_in:.2f} x {h_in:.2f} in, {px[0]} x {px[1]} px")


# ---------- mockup: front and back of a hoodie, drawn at 1 in = 20 px


HOODIE = "#151C2C"  # a dark navy blank
SHADE = "#0E1421"
LIGHT = "#1D2639"


def inner(svg):
    """The drawing inside an exported SVG, with its viewBox scale (1/100 in units)."""
    start = svg.index("<g transform")
    return svg[start : svg.rindex("</svg>")]


def hoodie_shape(cx, top, back):
    """A hoodie (size L, 23 in chest) centered on cx, with the neck points on y = top.

    Points are in inches from (cx, top) and drawn at 20 px per inch.
    """
    s = 20

    def pt(x, y):
        return f"{cx + x * s:.1f} {top + y * s:.1f}"

    def mirror(fn):
        return [fn(1), fn(-1)]

    g = []
    # Sleeves, behind the body: shoulder point, elbow, cuff, back up to the armpit.
    for k in (-1, 1):
        g.append(
            f'<path fill="{HOODIE}" d="M{pt(11.0 * k, 2.2)} Q{pt(14.6 * k, 3.6)} {pt(15.6 * k, 10)} '
            f"L{pt(17.4 * k, 25.4)} L{pt(13.5 * k, 26.0)} L{pt(12.4 * k, 14)} L{pt(11.4 * k, 9.5)} Z\"/>"
        )
        g.append(
            f'<path fill="{SHADE}" d="M{pt(17.4 * k, 25.2)} L{pt(17.6 * k, 28.2)} '
            f'L{pt(13.7 * k, 28.7)} L{pt(13.5 * k, 25.8)} Z"/>'
        )
    # Body: neck, sloped shoulders, straight sides.
    g.append(
        f'<path fill="{HOODIE}" d="M{pt(-3.6, 0)} L{pt(-11.0, 2.2)} Q{pt(-11.6, 3)} {pt(-11.5, 6)} '
        f"L{pt(-11.3, 26.5)} L{pt(11.3, 26.5)} L{pt(11.5, 6)} Q{pt(11.6, 3)} {pt(11.0, 2.2)} "
        f'L{pt(3.6, 0)} Z"/>'
    )
    g.append(f'<path fill="{SHADE}" d="M{pt(-11.3, 26.4)} L{pt(11.3, 26.4)} L{pt(11.1, 29)} L{pt(-11.1, 29)} Z"/>')
    # Armhole seams.
    for k in (-1, 1):
        g.append(
            f'<path fill="none" stroke="{SHADE}" stroke-width="2.5" '
            f'd="M{pt(11.0 * k, 2.2)} Q{pt(11.9 * k, 6)} {pt(11.4 * k, 9.5)}"/>'
        )
    if back:
        # The hood lying flat on the back, with its center seam.
        g.append(
            f'<path fill="{LIGHT}" d="M{pt(-5.8, 0.6)} C{pt(-7.4, -4)} {pt(-5, -9.2)} {pt(0, -9.2)} '
            f"C{pt(5, -9.2)} {pt(7.4, -4)} {pt(5.8, 0.6)} C{pt(4.6, 2.4)} {pt(2.4, 3)} {pt(0, 3)} "
            f'C{pt(-2.4, 3)} {pt(-4.6, 2.4)} {pt(-5.8, 0.6)} Z"/>'
        )
        g.append(f'<path fill="none" stroke="{SHADE}" stroke-width="2" d="M{pt(0, -9.2)} L{pt(0, 2.9)}"/>')
    else:
        # The hood from the front: outer hood, the opening, crossing at the neckline.
        g.append(
            f'<path fill="{LIGHT}" d="M{pt(-5.9, 0.8)} C{pt(-7.4, -4)} {pt(-5, -9.2)} {pt(0, -9.2)} '
            f'C{pt(5, -9.2)} {pt(7.4, -4)} {pt(5.9, 0.8)} L{pt(1.0, 4.4)} L{pt(-1.0, 4.4)} Z"/>'
        )
        g.append(
            f'<path fill="#070B14" d="M{pt(-4.3, 0.2)} C{pt(-5.2, -3.6)} {pt(-3.2, -7.6)} {pt(0, -7.6)} '
            f'C{pt(3.2, -7.6)} {pt(5.2, -3.6)} {pt(4.3, 0.2)} L{pt(0.5, 3.6)} L{pt(-0.5, 3.6)} Z"/>'
        )
        for k in (-1, 1):
            g.append(
                f'<path fill="none" stroke="#C9CFDA" stroke-width="5" stroke-linecap="round" '
                f'd="M{pt(1.9 * k, 2.6)} Q{pt(2.2 * k, 6.5)} {pt(2.1 * k, 10.5)}"/>'
            )
            g.append(f'<rect fill="#8D94A3" x="{cx + 2.1 * k * s - 3.5:.1f}" y="{top + 10.3 * s:.1f}" width="7" height="18" rx="3"/>')
        # Kangaroo pocket.
        g.append(
            f'<path fill="none" stroke="{SHADE}" stroke-width="3" d="M{pt(-7, 26.4)} L{pt(-4.8, 17.5)} '
            f'L{pt(4.8, 17.5)} L{pt(7, 26.4)}"/>'
        )
        for k in (-1, 1):
            g.append(
                f'<path fill="none" stroke="{SHADE}" stroke-width="3" '
                f'd="M{pt(4.8 * k, 17.5)} Q{pt(8.4 * k, 19.5)} {pt(8.6 * k, 24.5)}"/>'
            )
    return "\n".join(g)


def mockup(back_svg, chest_svg, back_size, chest_size):
    s = 20
    W, H = 1500, 920
    top = 260
    fx, bx = 375, 1125
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
        f'<rect width="{W}" height="{H}" fill="#E9ECF1"/>',
        hoodie_shape(fx, top, back=False),
        hoodie_shape(bx, top, back=True),
    ]
    # Chest print on the wearer's left chest (viewer's right): top 7 in below the neck point
    # (about 3.5 in below the front collar), centered 4.5 in from the center line.
    cw, ch = chest_size
    out.append(
        f'<g transform="translate({fx + 4.5 * s - cw * s / 2:.1f} {top + 7 * s:.1f}) scale(0.2)">{inner(chest_svg)}</g>'
    )
    # Back print: centered, top 3 in below the back collar seam (about 1 in below the neck point).
    bw, bh = back_size
    out.append(
        f'<g transform="translate({bx - bw * s / 2:.1f} {top + 4 * s:.1f}) scale(0.2)">{inner(back_svg)}</g>'
    )
    for x, t in ((fx, "FRONT"), (bx, "BACK")):
        d, _ = W700.path(t, 22, x, 48, 0.12, "middle")
        out.append(p(d, "#5F6D86"))
    note = "Dark navy hoodie, size L to scale (23 in chest). Chest print 4 in wide; back print 12 in wide."
    d, _ = W600.path(note, 15, W / 2, H - 24, 0, "middle")
    out.append(p(d, "#5F6D86"))
    out.append("</svg>")
    return "\n".join(out)


if __name__ == "__main__":
    main()
