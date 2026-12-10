"""Builds the My StatLine promo trading card (front, back, parallels, preview) in print/card/.

A standard trading card: 2.5 x 3.5 in trim, with 1/8 in bleed on every side (2.75 x 3.75 in files).
The look is a nod to mid-80s basketball cards (striped border, yellow frame, blue nameplate, cream
stat back with a red panel) but every mark on it is StatLine's own.

Text is shaped with HarfBuzz and written as outlines, so the SVG/PDF/PNG files need no fonts. The
font is Inter (SIL Open Font License). Same setup as print/hoodie/source/build.py, plus segno (QR)
and zxing-cpp (checks the printed QR decodes):

    python -m venv venv && ./venv/bin/pip install fonttools brotli uharfbuzz cairosvg pillow segno zxing-cpp
    npm pack @fontsource/inter && tar xzf fontsource-inter-*.tgz      # -> package/files/
    INTER_DIR=package/files DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib ./venv/bin/python build.py
"""

import io
import os
import random
from pathlib import Path

import cairosvg
import segno
import uharfbuzz as hb
import zxingcpp
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

OUT = Path(__file__).resolve().parent.parent
INTER = Path(os.environ.get("INTER_DIR", "package/files"))
URL = "https://mystatline.com/app"

# Sizes in 1/100 inch. The file is the trim plus bleed; keep text inside SAFE.
BLEED = 12.5
W, H = 250 + 2 * BLEED, 350 + 2 * BLEED
SAFE = BLEED + 12.5
# The 1986 Fleer card runs its art close to the cut: a thin colored border on the front, a thin
# cream margin on the back. Front: the yellow frame's outer edge sits FRONT_EDGE from the trim.
# Back: the panels sit BACK_EDGE from the trim. Both stay outside a ~1/32 in cutting tolerance.
FRONT_EDGE = 6
BACK_EDGE = 5

# StatLine brand (apps/web/app/globals.css, components/Logo.tsx) and the card palette.
ORANGE = "#E86A34"  # the brand orange, toned down for a 1986 ink-on-board look
CREAM = "#F7F2E8"
NAVY = "#0B1730"
NAVY2 = "#1A3054"
# Front photo sky: a faded night navy rather than near-black, like an '80s print of a night game.
SKY = ("#1B2742", "#24345A", "#34496F")
WARM_WHITE = "#FBF6EA"  # white type, slightly warm like ink on card
INK = "#24326A"  # back text
STOCK = "#EFE6D2"  # cream card stock
SALMON = "#DB6550"  # back panels
SHADE = "#F1CBBB"  # shaded stat columns
GREEN = "#34D399"

PARALLELS = {
    # name: (stripe colors top to bottom, frame, nameplate)
    # 1986 Fleer tones: brick red, dusty royal blue, cream (not white), buttery yellow, sky-blue plate.
    "base": (["#CF4338", "#F1EADA", "#3A5FA3", "#F1EADA", "#3A5FA3", "#F1EADA", "#CF4338"], "#EFCB57", "#4189C6"),
}


class Font:
    def __init__(self, weight=None, path=None):
        tt = TTFont(path or INTER / f"inter-latin-{weight}-normal.woff")
        tt.flavor = None
        buf = io.BytesIO()
        tt.save(buf)
        self.tt = TTFont(io.BytesIO(buf.getvalue()))
        self.glyphs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder()
        self.upem = self.tt["head"].unitsPerEm
        self.hb = hb.Font(hb.Face(hb.Blob(buf.getvalue())))

    def run(self, text, size, tracking=0.0):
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

    def text(self, text, size, x, y, fill, tracking=0.0, anchor="start", max_w=None):
        """Outlined text with its baseline at y. Squeezed horizontally if wider than max_w."""
        if not text:
            return ""
        glyphs, w = self.run(text, size, tracking)
        sx = min(1.0, max_w / w) if max_w else 1.0
        w *= sx
        if anchor == "middle":
            x -= w / 2
        elif anchor == "end":
            x -= w
        s = size / self.upem
        pen = SVGPathPen(self.glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
        for name, gx, gy in glyphs:
            self.glyphs[name].draw(TransformPen(pen, (s * sx, 0, 0, -s, x + gx * sx, y - gy)))
        return f'<path fill="{fill}" d="{pen.getCommands()}"/>'


W300, W600, W700, W800, W900 = Font(300), Font(600), Font(700), Font(800), Font(900)
SCRIPT = Font(path=Path(__file__).parent / "fonts" / "MrDafoe-Regular.ttf")  # OFL; see fonts/OFL.txt

LINE = [(391, 1366), (752, 1009), (1026, 1201), (1563, 655)]


def logo_line(tx, ty, k, line=CREAM, dot=ORANGE, width=170, dot_r=187):
    d = "M" + "L".join(f"{x} {y}" for x, y in LINE)
    return (
        f'<g transform="translate({tx:.2f} {ty:.2f}) scale({k:.5f})">'
        f'<path d="{d}" fill="none" stroke="{line}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'
        f'<circle cx="1563" cy="655" r="{dot_r}" fill="{dot}"/></g>'
    )


def mix(c1, c2, a):
    """c1 over c2 at opacity a, as an opaque hex colour."""
    p = [int(c[i:i + 2], 16) for c in (c1, c2) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(p[i] * a + p[i + 3] * (1 - a)):02X}" for i in range(3))


def sky_at(t):
    """The night-sky gradient behind the front photo, at t (0 top, 1 bottom)."""
    stops = [(0, SKY[0]), (0.55, SKY[1]), (1, SKY[2])]
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        if t <= t1:
            return mix(c1, c0, (t - t0) / (t1 - t0))
    return SKY[2]


def lit_icon(x, y, h, bg=None):
    """The StatLine mark with its two stadium lights, as one unit (the app icon without the tile):
    light banks, beams falling on the line, the line and the orange dot. Top-left at (x, y), h tall.

    The beams are opaque: white pre-mixed with the background colour bg(card_y) behind them. A
    see-through gradient (stop-opacity) comes out of cairo's PDF as a soft mask that macOS and
    some print RIPs paint solid white, so the print files carry no transparency."""
    vx, vy, vw, vh = 196, 230, 1663, 1331
    k = h / vh
    bulbs = "".join(
        f'<circle cx="{cx}" cy="{cy}" r="22" fill="#FFF6DF"/>' for cx in (414, 484, 555, 1446, 1516, 1586) for cy in (293, 359)
    )
    d = "M" + "L".join(f"{a} {b}" for a, b in LINE)
    bg = bg or (lambda cy: NAVY)

    def beam(gid, strength):
        # 0.4 white at the lights, fading to nothing by y=1500, then plain background to the beam's end.
        stops = []
        for i in range(21):
            iy = 402 + i * (2000 - 402) / 20
            a = 0.4 * strength * max(0.0, 1 - (iy - 402) / 1098)
            stops.append(f'<stop offset="{i / 20:.3f}" stop-color="{mix("#FFFFFF", bg(y + (iy - vy) * k), a)}"/>')
        return f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="0" y1="402" x2="0" y2="2000">{"".join(stops)}</linearGradient>'

    return (
        f'<g transform="translate({x - vx * k:.2f} {y - vy * k:.2f}) scale({k:.5f})">'
        + beam("iconbeam1", 1) + beam("iconbeam2", 0.75)
        + '<path d="M383 402H587L1364 2000H21Z" fill="url(#iconbeam1)"/>'
        '<path d="M1413 402H1617L1988 2000H632Z" fill="url(#iconbeam2)"/>'
        '<rect x="367" y="250" width="234" height="152" rx="26" fill="#213860"/>'
        '<rect x="1398" y="250" width="234" height="152" rx="26" fill="#213860"/>'
        f"{bulbs}"
        f'<path d="{d}" fill="none" stroke="{CREAM}" stroke-width="170" stroke-linecap="round" stroke-linejoin="round"/>'
        f'<circle cx="1563" cy="655" r="187" fill="{ORANGE}"/></g>'
    )


def light(cx, top, w, beam_to, beam_w, opacity):
    """A stadium light bank (housing + 2x3 bulbs) with its beam falling to y=beam_to."""
    h = w * 0.65
    bulbs = "".join(
        f'<circle cx="{cx - w * 0.3 + i * w * 0.3:.2f}" cy="{top + h * (0.3 + j * 0.42):.2f}" r="{w * 0.09:.2f}" fill="#FFF6DF"/>'
        for i in range(3)
        for j in range(2)
    )
    return (
        f'<path d="M{cx - w / 2:.2f} {top + h:.2f}H{cx + w / 2:.2f}L{cx + beam_w:.2f} {beam_to}H{cx - beam_w:.2f}Z" fill="url(#beam)" opacity="{opacity}"/>'
        f'<rect x="{cx - w / 2 - 1.2:.2f}" y="{top - 1.2:.2f}" width="{w + 2.4:.2f}" height="{h + 2.4:.2f}" rx="2.4" fill="#213860"/>{bulbs}'
    )


def crowd(x0, x1, y0, y1, seed=7):
    """Rows of heads in the stands: small dots, darker toward the back."""
    rnd = random.Random(seed)
    tones = ["#2A3B5E", "#33466C", "#3D5278", "#26365A", "#4A5F86"]
    out = []
    y = y0
    row = 0
    while y < y1:
        r = 2.1 + row * 0.25
        x = x0 + (row % 2) * r
        while x < x1:
            c = rnd.choice(tones)
            out.append(f'<circle cx="{x + rnd.uniform(-0.6, 0.6):.2f}" cy="{y + rnd.uniform(-0.5, 0.5):.2f}" r="{r:.2f}" fill="{c}"/>')
            x += r * 2.2
        y += r * 2.1
        row += 1
    return "".join(out)


def svg_doc(body, title, defs=""):
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W / 100:.3f}in" height="{H / 100:.3f}in" viewBox="0 0 {W} {H}">\n'
        f"<title>{title}</title>\n<defs>{defs}</defs>\n{body}\n</svg>\n"
    )


def rrect(x, y, w, h, r, fill, stroke=None, sw=0):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" rx="{r}" fill="{fill}"{s}/>'


FOIL = (
    '<linearGradient id="foil" x1="0" y1="0" x2="0.25" y2="1">'
    '<stop offset="0" stop-color="#FFF6D2"/><stop offset="0.18" stop-color="#F3D27A"/><stop offset="0.42" stop-color="#C9962E"/>'
    '<stop offset="0.52" stop-color="#8F6518"/><stop offset="0.62" stop-color="#D9AE4C"/><stop offset="0.82" stop-color="#FBE6A2"/>'
    '<stop offset="1" stop-color="#C08E2C"/></linearGradient>'
)


def serial_stamp(text, x, y, caption="STATLINE CERTIFIED ISSUE", foil_layer=False):
    """A numbered-card serial like a Topps autograph issue: a small tracked caption, and under it the
    number in thin, tall, condensed foil-gold numerals. Right-aligned at x, numerals' baseline at y.
    With foil_layer, only the numerals in black (the foil plate; the caption is printed ink)."""
    size, squeeze, tracking = 17, 0.74, 0.32
    w = W300.width(text, size, tracking) * squeeze
    numerals = W300.text(text, size, x, y, "url(#foil)" if not foil_layer else "#000000", tracking=tracking, anchor="end", max_w=w)
    if foil_layer:
        return numerals
    edge = numerals.replace('<path fill="url(#foil)"', '<path fill="#5A3F10" stroke="#5A3F10" stroke-width="0.35" stroke-linejoin="round"', 1)
    label_y = y - size * 0.78 - 3.2
    label = W700.text(caption, 4.3, x, label_y, "#C9D3E3", tracking=0.08, anchor="end")
    return label + edge + numerals


def gold_text(font, text, size, x, y, anchor="start", outline=NAVY, foil_layer=False):
    """Gold-foil lettering: a dark keyline under a foil-gradient fill. With foil_layer, just the letter
    shapes in solid black (the printer's foil plate)."""
    if foil_layer:
        return font.text(text, size, x, y, "#000000", anchor=anchor)
    shape = font.text(text, size, x, y, "url(#foil)", anchor=anchor)
    keyline = shape.replace('<path fill="url(#foil)"', f'<path fill="{outline}" stroke="{outline}" stroke-width="{size * 0.05:.2f}" stroke-linejoin="round"', 1)
    shadow = shape.replace('<path fill="url(#foil)"', f'<path fill="#000000" opacity="0.35" transform="translate({size * 0.04:.2f} {size * 0.05:.2f})"', 1)
    return shadow + keyline + shape


# ---------------------------------------------------------------- front


def crown_badge(x, y, w, ribbon):
    """Top-right badge: an orange crown with STATLINE, a yellow ribbon under it (ROOKIE 2026)."""
    h = w * 0.42
    pts = 5
    top = []
    for i in range(pts * 2 + 1):
        px = x + w * i / (pts * 2)
        py = y + (0 if i % 2 == 0 else h * 0.32)
        top.append(f"{px:.2f} {py:.2f}")
    crown = f'<path d="M{x:.2f} {y + h:.2f}L{"L".join(top)}L{x + w:.2f} {y + h:.2f}Z" fill="{ORANGE}" stroke="{WARM_WHITE}" stroke-width="1.4" stroke-linejoin="round"/>'
    label = W900.text("STATLINE", w * 0.19, x + w / 2, y + h * 0.9, WARM_WHITE, tracking=0.02, anchor="middle", max_w=w * 0.86)
    rib_y = y + h + 1.5
    rib_h = w * 0.2
    ribbon_path = (
        f'<path d="M{x - 2:.2f} {rib_y:.2f}H{x + w + 4:.2f}L{x + w - 2:.2f} {rib_y + rib_h:.2f}H{x - 4:.2f}Z" fill="#EFCB57" stroke="{WARM_WHITE}" stroke-width="1"/>'
    )
    rib_text = W900.text(ribbon, rib_h * 0.62, x + w / 2, rib_y + rib_h * 0.75, NAVY, tracking=0.08, anchor="middle")
    return crown + label + ribbon_path + rib_text


def front(parallel="base", one_of_one=False):
    stripes, frame, plate = PARALLELS[parallel]
    # Border stripes, full bleed: thick red at the ends, blue/white through the middle.
    cuts = [0, 62, 92, 150, 190, 262, 300, H]
    body = [f'<rect x="0" y="{a}" width="{W}" height="{b - a}" fill="{c}"/>' for a, b, c in zip(cuts, cuts[1:], stripes)]

    m = BLEED + FRONT_EDGE + 3  # photo edge; the frame is drawn 3 outside it
    fx, fy, fw, fh = m, m, W - 2 * m, H - 2 * m
    plate_h = 46
    photo_h = fh - plate_h
    # The yellow frame, then the night-game photo inside it.
    body.append(rrect(fx - 3, fy - 3, fw + 6, fh + 6, 15, frame))
    body.append(f'<clipPath id="photo"><rect x="{fx}" y="{fy}" width="{fw}" height="{photo_h + 12}" rx="12"/></clipPath>')
    art = [f'<rect x="{fx}" y="{fy}" width="{fw}" height="{photo_h + 12}" fill="url(#sky)"/>']
    art.append(crowd(fx - 4, fx + fw + 4, fy + photo_h - 58, fy + photo_h + 12))
    # Court floor edge and the big stat line rising over the crowd.
    art.append(f'<rect x="{fx}" y="{fy + photo_h - 8}" width="{fw}" height="20" fill="#C98B4E" opacity="0.9"/>')
    # The StatLine icon (line, dot and its two lights together) in the top left; the tag line centered.
    art.append(lit_icon(fx + 10, fy + 10, 70, bg=lambda cy: sky_at((cy - fy) / (photo_h + 12))))
    tag_y = fy + photo_h / 2 + 30
    # "My StatLine" signed above the slogan, like an autograph, slightly tilted.
    sig_y = tag_y - 36
    art.append(f'<g transform="rotate(-6 {W / 2} {sig_y})">'
               + SCRIPT.text("My StatLine", 31, W / 2, sig_y, ORANGE, anchor="middle") + "</g>")
    art.append(W900.text("YOUR PLAYERS. EVERY STAT. ONE FEED.", 10.6, W / 2, tag_y, WARM_WHITE, tracking=0.0, anchor="middle", max_w=fw - 22))
    art.append(W700.text("For Card Collectors, Fantasy Owners and Sports Fans", 8.2, W / 2, tag_y + 13, "#E8E1D0", anchor="middle", max_w=fw - 26))
    body.append(f'<g clip-path="url(#photo)">{"".join(art)}</g>')
    body.append(crown_badge(fx + fw - 60, fy + 10, 50, "ROOKIE 2026"))

    # Nameplate.
    py = fy + photo_h
    body.append(rrect(fx, py, fw, plate_h, 12, plate))
    body.append(f'<rect x="{fx}" y="{py}" width="{fw}" height="12" fill="{plate}"/>')
    body.append(f'<rect x="{fx}" y="{py - 0.6}" width="{fw}" height="2.6" fill="{frame}"/>')
    body.append(W900.text("www.mystatline.com", 21, W / 2, py + 25, WARM_WHITE, tracking=0.0, anchor="middle", max_w=fw - 20))
    body.append(W700.text("SPORTS APP • COLLECTOR-FORWARD", 9.4, W / 2, py + 38, "#EAF0F2", tracking=0.04, anchor="middle", max_w=fw - 20))

    foil = ""
    if one_of_one:
        # The serial stamp, bottom right of the photo over the crowd, like a numbered card.
        sx, sy = fx + fw - 10, fy + photo_h - 8
        body.append(serial_stamp("1/1", sx, sy))
        foil = serial_stamp("1/1", sx, sy, foil_layer=True)

    defs = (
        f'<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{SKY[0]}"/>'
        f'<stop offset="0.55" stop-color="{SKY[1]}"/><stop offset="1" stop-color="{SKY[2]}"/></linearGradient>'
    )
    name = f"{parallel}, 1/1" if one_of_one else parallel
    return svg_doc("\n".join(body), f"My StatLine promo card front ({name})", defs + FOIL), foil


# ---------------------------------------------------------------- back


def qr_block(x, y, size):
    """The QR code on a white tile (quiet zone included), as vector squares."""
    q = segno.make(URL, error="m")
    matrix = [list(row) for row in q.matrix]
    n = len(matrix)
    border = 3
    m = size / (n + 2 * border)
    cells = []
    for r, row in enumerate(matrix):
        c = 0
        while c < n:
            if row[c]:
                start = c
                while c < n and row[c]:
                    c += 1
                cells.append(f"M{x + (start + border) * m:.3f} {y + (r + border) * m:.3f}h{(c - start) * m:.3f}v{m:.3f}h{-(c - start) * m:.3f}z")
            else:
                c += 1
    return rrect(x, y, size, size, 4, "#FFFFFF") + f'<path fill="{NAVY}" d="{"".join(cells)}"/>', q.version, m


def shield(cx, top, w):
    """The white team-patch emblem: MY STATLINE over the logo line."""
    h = w * 0.95
    x0, x1 = cx - w / 2, cx + w / 2
    d = (
        f"M{x0 + 8:.2f} {top:.2f}H{x1 - 8:.2f}Q{x1:.2f} {top:.2f} {x1:.2f} {top + 8:.2f}V{top + h * 0.55:.2f}"
        f"Q{x1:.2f} {top + h * 0.72:.2f} {cx:.2f} {top + h:.2f}Q{x0:.2f} {top + h * 0.72:.2f} {x0:.2f} {top + h * 0.55:.2f}"
        f"V{top + 8:.2f}Q{x0:.2f} {top:.2f} {x0 + 8:.2f} {top:.2f}Z"
    )
    out = [f'<path d="{d}" fill="{WARM_WHITE}" stroke="{INK}" stroke-width="1.6"/>']
    out.append(W900.text("MY", 9, cx, top + 15, INK, tracking=0.06, anchor="middle"))
    out.append(W900.text("STATLINE", 13, cx, top + 28, INK, tracking=0.02, anchor="middle", max_w=w - 14))
    k = 0.021
    lw = (LINE[3][0] - LINE[0][0]) * k
    out.append(logo_line(cx - lw / 2 - LINE[0][0] * k, top + 37 - LINE[3][1] * k, k, line=INK))
    return "".join(out)


def back():
    body = [f'<rect width="{W}" height="{H}" fill="{STOCK}"/>']
    M = BLEED + BACK_EDGE  # panel edge
    x0, x1 = M, W - M
    pw = x1 - x0

    # Top panel: tag, emblem, card number.
    top_h = 82
    body.append(f'<rect x="{x0}" y="{M}" width="{pw}" height="{top_h}" fill="{SALMON}"/>')
    body.append(rrect(x0 + 6, M + 7, 54, 15, 3, INK))
    k = 0.0085
    body.append(logo_line(x0 + 9 - LINE[0][0] * k, M + 18 - LINE[0][1] * k, k, line=CREAM, width=200))
    body.append(W900.text("STATLINE", 6.4, x0 + 23, M + 17.6, CREAM, tracking=0.04))
    body.append(W900.text("No. 1", 11, x1 - 6, M + 18, INK, anchor="end"))
    body.append(shield(W / 2, M + 8, 66))

    # Name and bio.
    y = M + top_h + 22
    body.append(W900.text("MY STATLINE", 19, W / 2, y, INK, tracking=0.03, anchor="middle"))
    body.append(W700.text("LAUNCHED: 2026 • PLATFORMS: iPHONE, ANDROID, WEB", 6.6, W / 2, y + 11, INK, anchor="middle", max_w=pw - 6))
    body.append(W700.text("FOR: CARD COLLECTORS, FANTASY OWNERS & FANS", 6.6, W / 2, y + 20, INK, anchor="middle", max_w=pw - 6))

    body.append(W800.text("“Finally, an app that tracks player insights and trends.”", 7.4, W / 2, y + 33, SALMON, anchor="middle", max_w=pw - 6))

    # Stat table.
    ty = y + 45
    cols = [("Year", x0 + 4, "start"), ("Club", x0 + 26, "start"), ("LEAGUES", x0 + 86, "end"), ("PLAYERS", x0 + 115, "end"),
            ("SCORES", x0 + 141, "end"), ("LOGS", x0 + 160, "end"), ("TRENDS", x0 + 190, "end"), ("ALERTS", x0 + 218, "end")]
    # Real details, varied like a stat line: every player, live scores, last-10 game logs,
    # the weekly top-25 Trending board, and push alerts on phones / browser alerts on the web.
    rows = [["2026", "iPhone", "10", "ALL", "LIVE", "L10", "TOP 25", "PUSH"],
            ["2026", "Android", "10", "ALL", "LIVE", "L10", "TOP 25", "PUSH"],
            ["2026", "Web", "10", "ALL", "LIVE", "L10", "TOP 25", "WEB"]]
    row_h = 8.2
    table_h = 9 + row_h * (len(rows) + 1) + 3
    for ci in (3, 6):  # shaded columns, like the old stat backs
        cx = cols[ci][1]
        body.append(f'<rect x="{cx - 25:.2f}" y="{ty - 7}" width="27" height="{table_h:.2f}" fill="{SHADE}"/>')
    for name, cx, anchor in cols:
        body.append(W800.text(name, 5.6, cx, ty, INK, anchor=anchor))
    body.append(f'<rect x="{x0 + 3}" y="{ty + 2.2}" width="{pw - 6}" height="0.7" fill="{INK}"/>')
    for ri, row in enumerate(rows):
        ry = ty + 9 + ri * row_h
        for (name, cx, anchor), val in zip(cols, row):
            body.append((W800 if name in ("Year", "Club") else W600).text(val, 5.8, cx, ry, INK, anchor=anchor))
    tot_y = ty + 9 + len(rows) * row_h
    body.append(f'<rect x="{x0 + 3}" y="{tot_y - 6.2}" width="{pw - 6}" height="0.7" fill="{INK}"/>')
    for (name, cx, anchor), val in zip(cols, ["Pro Totals", "", "10", "ALL", "24/7", "L10", "7 DAYS", "3 WAYS"]):
        body.append(W800.text(val, 5.8, cx, tot_y + 1, INK, anchor=anchor))

    # Big bottom panel: QR + pitch.
    by = ty + table_h + 2
    bh = H - M - 12 - by
    body.append(f'<rect x="{x0}" y="{by:.2f}" width="{pw}" height="{bh:.2f}" fill="{SALMON}"/>')
    qs = min(bh - 14, 92)
    qr, version, module = qr_block(x0 + 8, by + (bh - qs) / 2, qs)
    body.append(qr)
    tx = x0 + 8 + qs + 9
    tw = x1 - 8 - tx
    ty2 = by + (bh - 78) / 2 + 12
    body.append(W900.text("SCAN TO", 12.5, tx, ty2, WARM_WHITE, tracking=0.02, max_w=tw))
    body.append(W900.text("GET THE APP", 12.5, tx, ty2 + 14, WARM_WHITE, tracking=0.02, max_w=tw))
    body.append(f'<rect x="{tx}" y="{ty2 + 20}" width="{min(tw, 60)}" height="1.4" fill="{WARM_WHITE}" opacity="0.8"/>')
    for i, line in enumerate(["Your players.", "Every stat.", "One feed."]):
        body.append(W800.text(line, 8.6, tx, ty2 + 32 + i * 10, CREAM, max_w=tw))
    body.append(W700.text("mystatline.com/app", 6.6, tx, ty2 + 64, WARM_WHITE, max_w=tw))

    # Footer.
    fy = H - M - 3
    body.append(W600.text("© 2026 MY STATLINE • MYSTATLINE.COM • NOT AFFILIATED WITH ANY LEAGUE OR TEAM", 3.9, x0 + 2, fy, INK, max_w=pw - 22))
    body.append(f'<circle cx="{x1 - 7}" cy="{fy - 3.5}" r="6.5" fill="none" stroke="{INK}" stroke-width="0.8"/>')
    k = 0.0065
    body.append(logo_line(x1 - 12.2 - LINE[0][0] * k, fy - 0.8 - LINE[0][1] * k, k, line=INK, width=220))
    return svg_doc("\n".join(body), "My StatLine promo card back"), version, module


# ---------------------------------------------------------------- export


def export(svg, stem):
    stem.parent.mkdir(parents=True, exist_ok=True)
    stem.with_suffix(".svg").write_text(svg)
    cairosvg.svg2pdf(bytestring=svg.encode(), write_to=str(stem.with_suffix(".pdf")))
    png = stem.with_suffix(".png")
    # 600 dpi for print; a 300 dpi copy comes back for the previews and the QR check.
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(png), dpi=600)
    with Image.open(png) as im:
        im.load()
        im = im.convert("RGB")
        im.save(png, dpi=(600, 600))
        return im.resize((im.width // 2, im.height // 2), Image.LANCZOS)


def trimmed(im):
    b = round(BLEED * 3)  # 1/100 in -> px at 300 dpi
    return im.crop((b, b, im.width - b, im.height - b))


def preview(cards, path):
    """Trimmed cards side by side, square-cut like a real card, on a dark table, for sharing."""
    from PIL import ImageDraw

    gap, pad = 80, 90
    w = sum(c.width for c in cards) + gap * (len(cards) - 1) + pad * 2
    h = cards[0].height + pad * 2
    sheet = Image.new("RGB", (w, h), "#0A1222")
    x = pad
    for c in cards:
        sheet.paste(c, (x, pad))
        x += c.width + gap
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path, dpi=(300, 300))


def main():
    fronts = {}
    for name in PARALLELS:
        svg, _ = front(name)
        fronts[name] = export(svg, OUT / "front" / f"statline-card-front-{name}")
    back_svg, version, module = back()
    back_im = export(back_svg, OUT / "back" / "statline-card-back")

    # The 1/1: the base front with a gold-foil serial and its foil plate; it uses the regular back.
    one_svg, one_foil = front("base", one_of_one=True)
    one_front = export(one_svg, OUT / "one-of-one" / "statline-card-1of1-front")
    export(svg_doc(f'<rect width="{W}" height="{H}" fill="#FFFFFF"/>' + one_foil, "Foil plate: 1/1 front"), OUT / "one-of-one" / "statline-card-1of1-front-FOIL")

    texts = [r.text for r in zxingcpp.read_barcodes(back_im)]
    assert URL in texts, f"QR did not decode: {texts}"
    print(f"QR v{version}, module {module / 100 * 25.4:.2f} mm, decodes to {URL}")

    preview([trimmed(fronts["base"]), trimmed(back_im)], OUT / "preview" / "statline-card-preview.png")
    preview([trimmed(one_front), trimmed(back_im)], OUT / "preview" / "statline-card-1of1-preview.png")
    print("ok")

if __name__ == "__main__":
    main()
