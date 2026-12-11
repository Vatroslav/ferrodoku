"""One-off optimizer for the region palette. The result is pasted into levels.js (PALETTE).

Goal: 11 light region colors (the board goes up to 11x11) that stay as far apart as possible in
OKLab, so any two neighbouring regions are easy to tell apart, while staying light enough for a
dark X mark and the Ferro piece to read on top of them.

Order matters: a board of size n uses the first n colors, so the first 6 are picked as the best
6-subset and every next color is added greedily to keep each prefix as spread out as possible.

Run (Git Bash, repo root ~/github/ferrodoku):
    python scripts/palette-optimize.py
"""

import itertools
import math
import random

COUNT = 11
FIRST = 6  # smallest board
L_MIN, L_MAX = 0.74, 0.93
C_MIN, C_MAX = 0.05, 0.16
SEED = 7
RESTARTS = 40
STEPS = 6000


def oklch_to_oklab(L, C, h):
    return (L, C * math.cos(math.radians(h)), C * math.sin(math.radians(h)))


def oklab_to_linear_srgb(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_**3, m_**3, s_**3
    return (
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )


def in_gamut(lch):
    return all(-1e-4 <= v <= 1 + 1e-4 for v in oklab_to_linear_srgb(*oklch_to_oklab(*lch)))


def to_hex(lch):
    def enc(c):
        c = min(1.0, max(0.0, c))
        c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
        return round(c * 255)

    r, g, b = oklab_to_linear_srgb(*oklch_to_oklab(*lch))
    return "#%02x%02x%02x" % (enc(r), enc(g), enc(b))


def dist(p, q):
    a, b = oklch_to_oklab(*p), oklch_to_oklab(*q)
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def min_dist(cols):
    return min(dist(p, q) for p, q in itertools.combinations(cols, 2))


def random_color(rnd):
    while True:
        lch = (rnd.uniform(L_MIN, L_MAX), rnd.uniform(C_MIN, C_MAX), rnd.uniform(0, 360))
        if in_gamut(lch):
            return lch


def perturb(lch, rnd, scale):
    for _ in range(50):
        L = min(L_MAX, max(L_MIN, lch[0] + rnd.gauss(0, 0.02 * scale)))
        C = min(C_MAX, max(C_MIN, lch[1] + rnd.gauss(0, 0.02 * scale)))
        h = (lch[2] + rnd.gauss(0, 12 * scale)) % 360
        if in_gamut((L, C, h)):
            return (L, C, h)
    return lch


def optimize(rnd):
    cols = [random_color(rnd) for _ in range(COUNT)]
    best = min_dist(cols)
    for step in range(STEPS):
        scale = 1.0 - 0.9 * step / STEPS
        # move one color of the closest pair
        pair = min(itertools.combinations(range(COUNT), 2), key=lambda ij: dist(cols[ij[0]], cols[ij[1]]))
        i = rnd.choice(pair)
        old = cols[i]
        cols[i] = perturb(old, rnd, scale)
        d = min_dist(cols)
        if d >= best:
            best = d
        else:
            cols[i] = old
    return best, cols


def order(cols):
    first = max(itertools.combinations(range(COUNT), FIRST), key=lambda s: min_dist([cols[i] for i in s]))
    chosen = list(first)
    rest = [i for i in range(COUNT) if i not in chosen]
    while rest:
        nxt = max(rest, key=lambda i: min_dist([cols[j] for j in chosen + [i]]))
        chosen.append(nxt)
        rest.remove(nxt)
    return [cols[i] for i in chosen]


HUE_NAMES = [
    (15, "pink"),
    (45, "red"),
    (70, "orange"),
    (95, "peach"),
    (115, "yellow"),
    (135, "lime"),
    (165, "green"),
    (195, "mint"),
    (225, "cyan"),
    (265, "blue"),
    (300, "violet"),
    (335, "lilac"),
    (360, "pink"),
]


def name(lch):
    if lch[1] < 0.06:
        return "sand" if 40 < lch[2] < 120 else "grey"
    for limit, n in HUE_NAMES:
        if lch[2] < limit:
            return n
    return "pink"


if __name__ == "__main__":
    rnd = random.Random(SEED)
    best_d, best_cols = -1, None
    for _ in range(RESTARTS):
        d, cols = optimize(rnd)
        if d > best_d:
            best_d, best_cols = d, cols
    ordered = order(best_cols)
    print("min OKLab distance, all %d: %.3f" % (COUNT, best_d))
    for k in range(FIRST, COUNT + 1):
        print("  first %2d: %.3f" % (k, min_dist(ordered[:k])))
    print()
    for lch in ordered:
        print('    "%s", // %s (L %.2f C %.2f h %3.0f)' % (to_hex(lch), name(lch), *lch))
