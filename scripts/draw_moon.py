"""Draws the two moons in src/ui/Backdrop/pictures (night and day). Run it again only to change how they look:

    python3 scripts/draw_moon.py <moon map> src/ui/Backdrop/pictures

Needs numpy, scipy and Pillow.
The moon map is lroc_color_poles_1k.jpg of NASA's CGI Moon Kit (https://svs.gsfc.nasa.gov/4720), see docs/CREDITS.md.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates


def smooth(value, start, end):
    share = np.clip((value - start) / (end - start), 0, 1)
    return share * share * (3 - 2 * share)


def moon(source, folder):
    """The near side of the moon, as a ball seen from far away."""
    size, inner = 192, 768
    world = np.asarray(Image.open(source).convert("RGB"), float) / 255
    y, x = np.mgrid[0:inner, 0:inner] / (inner - 1) * 2 - 1
    y, x = -y * 1.02, x * 1.02
    away = x * x + y * y
    z = np.sqrt(np.clip(1 - away, 0, 1))
    tilt = np.radians(-24)  # as it hangs in the evening, seen from Israel
    x, y = x * np.cos(tilt) - y * np.sin(tilt), x * np.sin(tilt) + y * np.cos(tilt)
    row = (0.5 - np.arcsin(np.clip(y, -1, 1)) / np.pi) * (world.shape[0] - 1)
    column = (0.5 + np.arctan2(x, z) / (2 * np.pi)) * (world.shape[1] - 1)
    face = np.stack([map_coordinates(world[..., c], [row, column], order=1, mode="nearest") for c in range(3)], -1)
    grey = face.mean(-1)
    tone = np.clip((grey - np.percentile(grey[away < 0.9], 2)) / np.ptp(np.percentile(grey[away < 0.9], [2, 99])), 0, 1)
    edge = 1 - smooth(np.sqrt(away), 0.965, 1.0)
    limb = 0.8 + 0.2 * z ** 0.5
    night = np.dstack([(0.5 + 0.5 * tone[..., None] ** 0.85) * limb[..., None] * np.array([1, 0.97, 0.92]), edge])
    # By day only the bright parts show; the dark seas are the blue of the sky itself.
    day = np.dstack([np.ones_like(face), edge * (0.42 + 0.58 * tone) * limb])
    for name, picture in (("moon", night), ("moon-day", day)):
        Image.fromarray((np.clip(picture, 0, 1) * 255).round().astype("uint8"), "RGBA").resize((size, size), Image.LANCZOS).save(
            folder / f"{name}.webp", quality=82, method=6
        )


if __name__ == "__main__":
    moon(sys.argv[1], Path(sys.argv[2]))
