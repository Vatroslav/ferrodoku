"""Generates the PWA icons (192, 512, 512-maskable) and the favicon (favicon.ico in the repo
root, icons/favicon-32.png).

App icon (Vatra's pick, 12.12.2026., "ploča, srednje lice"): the icon is the board itself - four
regions in the first board colors to the edge, dark gutters between them with rounded inner
corners as on the board, Ferro's round face with a white rim in the middle. No background around
the board: the maskable icon is full-bleed and the phone cuts it to its shape; the "any" icons
are the same board as a rounded square. Candidates: photos/_work/make_icon_style.py.

Favicon: only the round face with an amber rim (the board would be mush at 16-32 px).

The face is img/icon-face.jpg, cut from Vatra's photo by scripts/make-pieces.py (the crop
marked "icon" in photos/crops.json). Only cropping, scaling and a round mask - no generated
pixels.

After changing the icons, bump ICON_V in manifest.webmanifest and index.html: since Chrome 144
an installed app picks up a new icon only when its URL changes.

Run (Git Bash, repo root ~/github/ferrodoku):
    python scripts/make-icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
FACE = ROOT / "img" / "icon-face.jpg"
GUTTER = (0x12, 0x36, 0x29)  # --edge-color in style.css
WHITE = (255, 255, 255)
ACCENT = (240, 180, 90)  # the favicon rim (the accent before the green look)
TILES = ["#f89660", "#a8f8ff", "#c3fd88", "#fdb9fd"]  # first board colors from levels.js
FACE_RATIO = 0.56  # face diameter / icon side; face and rim stay inside the 80 % safe circle
SS = 4  # supersampling


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def make_icon(size, face, rounded=True):
    """The board as the icon. rounded=False: full-bleed square for the maskable icon."""
    s = size * SS
    img = Image.new("RGB", (s, s), GUTTER)
    d = ImageDraw.Draw(img)
    half = s / 2
    gap = s * 0.016  # half of the gutter, on each side of the middle lines
    out = s * 0.2  # outer edges run past the image, so only the inner corners are rounded
    for k, color in enumerate(TILES):
        x = k % 2
        y = k // 2
        box = [
            -out if x == 0 else half + gap,
            -out if y == 0 else half + gap,
            half - gap if x == 0 else s + out,
            half - gap if y == 0 else s + out,
        ]
        d.rounded_rectangle(box, radius=s * 0.07, fill=hex_rgb(color))

    # the face, round, white rim, a darker edge under it like the pieces and buttons
    c = s / 2
    diam = int(s * FACE_RATIO)
    rim = s * 0.03
    r = diam / 2 + rim
    d.ellipse([c - r, c - r + s * 0.018, c + r, c + r + s * 0.018], fill=GUTTER)
    d.ellipse([c - r, c - r, c + r, c + r], fill=WHITE)
    round_mask = Image.new("L", (diam, diam), 0)
    ImageDraw.Draw(round_mask).ellipse([0, 0, diam - 1, diam - 1], fill=255)
    img.paste(face.resize((diam, diam), Image.LANCZOS), (int(c - diam / 2), int(c - diam / 2)), round_mask)

    img = img.convert("RGBA")
    if rounded:
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
        img.putalpha(mask)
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
    make_icon(192, face).save(out / "icon-192.png")
    make_icon(512, face).save(out / "icon-512.png")
    make_icon(512, face, rounded=False).save(out / "icon-512-maskable.png")
    fav = make_favicon(face)
    fav.save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    fav.resize((32, 32), Image.LANCZOS).save(out / "favicon-32.png")
    print("icons saved to icons/, favicon.ico to the repo root")
