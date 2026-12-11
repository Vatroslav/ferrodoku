"""Generates the PWA icons (192, 512, 512-maskable): Ferro's face over a 2x2 piece of board,
and the favicon (favicon.ico in the repo root, icons/favicon-32.png): the round face alone.

The face is img/icon-face.jpg, cut from Vatra's photo by scripts/make-pieces.py (the crop
marked "icon" in photos/crops.json). Only cropping, scaling and a round mask - no generated
pixels.

Run (Git Bash, repo root ~/github/ferrodoku):
    python scripts/make-icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
FACE = ROOT / "img" / "icon-face.jpg"
BG = (28, 34, 48)
ACCENT = (240, 180, 90)  # --accent in style.css
TILES = ["#f89660", "#a8f8ff", "#c3fd88", "#fdb9fd"]  # first board colors from levels.js
SS = 4  # supersampling


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def make_icon(size, content_scale, face):
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    mask = Image.new("L", (s, s), 0)
    # a maskable icon is cut to shape by the phone, so it fills the whole square
    radius = int(s * 0.22) if content_scale == 1.0 else 0
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=radius, fill=255)
    img.paste(Image.new("RGBA", (s, s), BG + (255,)), (0, 0), mask)

    d = ImageDraw.Draw(img)
    board = s * 0.80 * content_scale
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

    # the face, round, in the middle of the board with a dark rim like the board lines
    rim = s * 0.018
    diam = int(board * 0.84)
    cx = cy = s / 2
    d.ellipse([cx - diam / 2 - rim, cy - diam / 2 - rim, cx + diam / 2 + rim, cy + diam / 2 + rim], fill=BG)
    round_mask = Image.new("L", (diam, diam), 0)
    ImageDraw.Draw(round_mask).ellipse([0, 0, diam - 1, diam - 1], fill=255)
    img.paste(face.resize((diam, diam), Image.LANCZOS), (int(cx - diam / 2), int(cy - diam / 2)), round_mask)
    return img.resize((size, size), Image.LANCZOS)


def make_favicon(face):
    """Browser tab icon: only the round face with an amber rim (the board would be mush at
    16-32 px). The rim keeps it visible on light and dark tab bars."""
    s = 256
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(img).ellipse([0, 0, s - 1, s - 1], fill=ACCENT)
    rim = int(s * 0.07)
    diam = s - 2 * rim
    round_mask = Image.new("L", (diam, diam), 0)
    ImageDraw.Draw(round_mask).ellipse([0, 0, diam - 1, diam - 1], fill=255)
    img.paste(face.resize((diam, diam), Image.LANCZOS), (rim, rim), round_mask)
    return img


if __name__ == "__main__":
    face = Image.open(FACE).convert("RGB")
    out = ROOT / "icons"
    make_icon(192, 1.0, face).save(out / "icon-192.png")
    make_icon(512, 1.0, face).save(out / "icon-512.png")
    make_icon(512, 0.72, face).save(out / "icon-512-maskable.png")
    fav = make_favicon(face)
    fav.save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    fav.resize((32, 32), Image.LANCZOS).save(out / "favicon-32.png")
    print("icons saved to icons/, favicon.ico to the repo root")
