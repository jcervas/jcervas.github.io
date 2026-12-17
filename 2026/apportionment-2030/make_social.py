"""Social-media copies of the figures: each PNG in png/ gets a footer strip with
the source and author on the left and the black CMU logo on the right.
Writes png/social/*.png. Run after make_figures.py."""
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
V = re.search(r"from Vintage (\d{4})", (HERE / "out" / "numbers.md").read_text()).group(1)
FONT = "/usr/share/fonts/opentype/inter/Inter-{}.otf"
AUTHOR = "Jonathan Cervas, Carnegie Mellon University · jonathancervas.com"
SRC_2030 = f"Author's projection from U.S. Census Bureau Vintage {V} estimates"
SRC_1960 = "U.S. Census Bureau, apportionment results, 1960 and 2020"
SRC_REG = f"U.S. Census Bureau apportionment results; 2030 projected from Vintage {V} estimates"
SRC_LONG = f"U.S. Census Bureau; 2030 is the author's projection from Vintage {V} estimates"
FIGS = {
    "seat-cartogram": SRC_2030, "seat-cartogram-split": SRC_2030,
    "seat-cartogram-1960": SRC_1960, "seat-cartogram-1960-split": SRC_1960,
    "seats-by-region": SRC_REG,
    "seat-cartogram-1960-2030": SRC_LONG, "seat-cartogram-1960-2030-split": SRC_LONG,
}
logo = Image.open(HERE / "png" / "cmu-logo-black.png").convert("RGBA")
(HERE / "png" / "social").mkdir(exist_ok=True)


def wrap(draw, label, text, f_b, f_r, width):
    """Split 'label text' into lines that fit width; label only on the first line."""
    lines, cur, lead = [], "", draw.textlength(label + " ", font=f_b)
    for word in text.split():
        trial = (cur + " " + word).strip()
        if lead + draw.textlength(trial, font=f_r) > width and cur:
            lines.append(cur); cur, lead = word, 0
        else:
            cur = trial
    lines.append(cur)
    return lines


for name, src in FIGS.items():
    im = Image.open(HERE / "png" / f"{name}.png").convert("RGBA")
    w, h = im.size
    fs = 22                                   # figures are 2x renders: 11px type
    f_r, f_b = ImageFont.truetype(FONT.format("Regular"), fs), ImageFont.truetype(FONT.format("SemiBold"), fs)
    s = max(64, int(w * (0.05 if w > 1500 else 0.07)))   # logo size
    pad = int(fs * 1.1)
    probe = ImageDraw.Draw(im)
    tw = w - s - 3 * pad
    rows = [("Source:", l, i == 0) for i, l in enumerate(wrap(probe, "Source:", src, f_b, f_r, tw))]
    rows += [("Author:", l, i == 0) for i, l in enumerate(wrap(probe, "Author:", AUTHOR, f_b, f_r, tw))]
    lh = int(fs * 1.45)
    foot = max(s, lh * len(rows)) + 2 * pad
    out = Image.new("RGBA", (w, h + foot), (255, 255, 255, 255))
    out.alpha_composite(im, (0, 0))
    d = ImageDraw.Draw(out)
    d.line([(pad, h + pad // 2), (w - pad, h + pad // 2)], fill=(210, 210, 210), width=2)
    y = h + pad + (foot - 2 * pad - lh * len(rows)) // 2 + 4
    for label, text, first in rows:
        x = pad
        if first:
            d.text((x, y), label, font=f_b, fill=(60, 60, 60)); x += d.textlength(label + " ", font=f_b)
        else:
            x += d.textlength(label + " ", font=f_b)
        d.text((x, y), text, font=f_r, fill=(100, 100, 100)); y += lh
    out.alpha_composite(logo.resize((s, s), Image.LANCZOS), (w - s - pad, h + (foot - s) // 2 + pad // 4))
    out.convert("RGB").save(HERE / "png" / "social" / f"{name}.png")
    print(name, out.size)
