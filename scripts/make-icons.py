"""Generates the PWA icons (192, 512, 512-maskable). Placeholder: a paw on a 2x2 piece of
board. To be replaced with Ferro's face once the photos are in.

Run (Git Bash, repo root ~/github/ferrodoku):
    python scripts/make-icons.py
"""

from PIL import Image, ImageDraw

BG = (28, 34, 48)
TILES = ["#f89660", "#a8f8ff", "#c3fd88", "#fdb9fd"]  # first board colors from levels.js
EDGE = (28, 34, 48)
PAW = (38, 43, 56)
SS = 4  # supersampling


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def make_icon(size, content_scale):
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
    img.paste(Image.new("RGBA", (s, s), BG + (255,)), (0, 0), mask)

    d = ImageDraw.Draw(img)
    board = s * 0.70 * content_scale
    x0 = (s - board) / 2
    y0 = (s - board) / 2
    half = board / 2
    gap = s * 0.02
    for k, color in enumerate(TILES):
        tx = x0 + (k % 2) * half
        ty = y0 + (k // 2) * half
        d.rounded_rectangle(
            [tx + gap / 2, ty + gap / 2, tx + half - gap / 2, ty + half - gap / 2],
            radius=int(s * 0.04),
            fill=hex_rgb(color),
        )

    # paw on the top-left tile, same shape as the placeholder piece in app.js (viewBox 100)
    unit = half * 0.72 / 100
    cx0 = x0 + half * 0.14
    cy0 = y0 + half * 0.14

    def ellipse(cx, cy, rx, ry):
        d.ellipse(
            [cx0 + (cx - rx) * unit, cy0 + (cy - ry) * unit, cx0 + (cx + rx) * unit, cy0 + (cy + ry) * unit],
            fill=PAW,
        )

    ellipse(50, 66, 21, 17)
    ellipse(25, 44, 9, 11)
    ellipse(41, 28, 9, 11.5)
    ellipse(59, 28, 9, 11.5)
    ellipse(75, 44, 9, 11)
    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    make_icon(192, 1.0).save("icons/icon-192.png")
    make_icon(512, 1.0).save("icons/icon-512.png")
    make_icon(512, 0.72).save("icons/icon-512-maskable.png")
    print("icons saved to icons/")
