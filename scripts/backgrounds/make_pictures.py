"""Makes the background pictures in src/ui/Backdrop/pictures. Run it again only to change how they look:

    python3 scripts/backgrounds/make_pictures.py <moon map> src/ui/Backdrop/pictures

Needs numpy, scipy and Pillow. Silk and water are computed here, from nothing: no photo and no image generator.
The moon map is lroc_color_poles_1k.jpg of NASA's CGI Moon Kit (https://svs.gsfc.nasa.gov/4720), see docs/CREDITS.md.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

WIDTH, HEIGHT = 440, 956  # an iPhone's shape; enough, because nothing in them is sharp


def smooth(value, start, end):
    share = np.clip((value - start) / (end - start), 0, 1)
    return share * share * (3 - 2 * share)


def colour(hex_text):
    return np.array([int(hex_text[i : i + 2], 16) for i in (1, 3, 5)], float) / 255


def ramp(tone, stops):
    """Colours a 0..1 picture by stops of (tone, "#rrggbb")."""
    at = [stop[0] for stop in stops]
    colours = np.array([colour(stop[1]) for stop in stops])
    return np.stack([np.interp(tone, at, colours[:, c]) for c in range(3)], -1)


def save(folder, name, picture, quality=84):
    noise = np.random.default_rng(3).uniform(-0.6, 0.6, picture.shape[:2])[..., None]  # hides steps between shades
    Image.fromarray(np.clip(picture * 255 + noise, 0, 255).round().astype("uint8")).save(folder / f"{name}.webp", quality=quality, method=6)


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
    night = np.dstack([(0.5 + 0.5 * tone[..., None] ** 0.85) * limb[..., None] * colour("#fff8ea"), edge])
    # By day only the bright parts show; the dark seas are the blue of the sky itself.
    day = np.dstack([np.ones_like(face), edge * (0.42 + 0.58 * tone) * limb])
    for name, picture in (("moon", night), ("moon-day", day)):
        Image.fromarray((np.clip(picture, 0, 1) * 255).round().astype("uint8"), "RGBA").resize((size, size), Image.LANCZOS).save(
            folder / f"{name}.webp", quality=82, method=6
        )


def silk(folder):
    """A cloth with a few wide folds, lit from the top left."""
    pad = 60  # cut off at the end, so the smoothing has no edges to stumble on
    y, x = np.mgrid[-pad : HEIGHT + pad, -pad : WIDTH + pad] / WIDTH
    bend = 0.32 * np.sin(1.7 * y + 0.6) + 0.12 * np.sin(3.1 * x + 1.9 * y + 1.0)
    across = x * 0.86 - y * 0.5 + bend
    height = 0.13 * np.sin(5.2 * across + 0.5) + 0.045 * np.sin(11.5 * across + 2.2 * y + 1.4 * np.sin(2.1 * y)) + 0.008 * np.sin(21 * across - 2.6 * y)
    height = gaussian_filter(height, 9)
    down, right = np.gradient(height * WIDTH)
    length = np.sqrt(right**2 + down**2 + 1)
    normal = np.stack([-right, -down, np.ones_like(right)], -1) / length[..., None]
    light = np.array([-0.55, -0.5, 0.67])
    light /= np.linalg.norm(light)
    lit = np.clip(normal @ light, 0, 1)
    half = light + np.array([0, 0, 1.0])
    half /= np.linalg.norm(half)
    shine = np.clip(normal @ half, 0, 1) ** 14
    tone = gaussian_filter(0.72 * lit + 0.42 * shine, 5)[pad:-pad, pad:-pad]
    tone = (tone - tone.min()) / np.ptp(tone)
    save(folder, "silk-dark", ramp(tone, [(0, "#14061f"), (0.35, "#2c0f3f"), (0.65, "#50205d"), (0.88, "#6f3273"), (1, "#814584")]))
    save(folder, "silk-light", ramp(tone, [(0, "#cda6d6"), (0.35, "#e0bfe4"), (0.65, "#efd7ef"), (0.88, "#faecf8"), (1, "#ffffff")]))


def water(folder):
    """Sunlight on the floor of a pool: rays are bent by a wavy surface and land closer together or further apart."""
    random = np.random.default_rng(12)
    pad, finer = 160, 4
    rows, columns = (HEIGHT + 2 * pad) * finer, (WIDTH + 2 * pad) * finer
    y, x = np.mgrid[0:rows, 0:columns].astype(np.float32) / finer
    slope_x, slope_y = np.zeros_like(x), np.zeros_like(x)
    for _ in range(34):
        length = random.uniform(85, 240)
        angle = random.uniform(0, 2 * np.pi)
        k = 2 * np.pi / length
        wave = np.cos(k * (x * np.cos(angle) + y * np.sin(angle)) + random.uniform(0, 7)) * (length / 170) ** 0.6
        slope_x += wave * np.cos(angle)
        slope_y += wave * np.sin(angle)
    depth = 5.2
    floor, _, _ = np.histogram2d((y + depth * slope_y).ravel(), (x + depth * slope_x).ravel(), bins=(HEIGHT, WIDTH), range=((pad, pad + HEIGHT), (pad, pad + WIDTH)))
    floor = floor / finer**2
    floor = floor[:, ::-1]  # the brightest lines on the left: Hebrew text starts on the right
    down = smooth(np.linspace(0, 1, HEIGHT), 0.05, 0.8)[:, None]
    floor = gaussian_filter(floor, 3.6) * (1 - down) + gaussian_filter(floor, 11) * down  # the deeper, the softer
    tone = (1 - np.exp(-0.7 * floor)) * (1 - 0.42 * down)
    tone = smooth(tone, np.percentile(tone, 0.5) * 0.8, np.percentile(tone, 99.8))
    save(folder, "water-dark", ramp(tone, [(0, "#04262f"), (0.4, "#07404b"), (0.7, "#0c5560"), (1, "#176c76")]))
    save(folder, "water-light", ramp(tone, [(0, "#8fd3d6"), (0.4, "#abe1e1"), (0.7, "#c2ecea"), (1, "#e4f9f6")]))


if __name__ == "__main__":
    target = Path(sys.argv[2])
    moon(sys.argv[1], target)
    silk(target)
    water(target)
