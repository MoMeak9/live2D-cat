"""Prepare the cat skins and app icons from the original cel artwork.

Every skin shares the yellow cat's outline, so it also shares the Cubism rig
(YellowCat.moc3). A skin only swaps the textures: a static portrait, the
animated base cel and the eye map. The keyboard, mouse pad and mouse are drawn
by app/desk-props.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent
ART = ROOT / "art"
ASSETS = ROOT.parent / "app" / "assets"

TEXTURE_SIZE = (820, 1024)
# The rig's canvas. Eye shapes and point colours are traced in these units.
RIG_SIZE = (1025, 1280)

YELLOW_FUR = (253, 194, 1)
INK = (4, 2, 2)
WHITE = (252, 252, 252)


def smoothstep(edge0, edge1, value):
    t = np.clip((value - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def rig_grid(size):
    """Rig coordinates of every pixel centre in an image of `size`."""
    width, height = size
    xs = (np.arange(width) + 0.5) * RIG_SIZE[0] / width
    ys = (np.arange(height) + 0.5) * RIG_SIZE[1] / height
    return np.meshgrid(xs, ys)


def ellipse_distance(x, y, cx, cy, rx, ry):
    """Approximate signed distance to an ellipse, in rig pixels."""
    return (np.hypot((x - cx) / rx, (y - cy) / ry) - 1) * min(rx, ry)


def smooth_union(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def siamese_points(size):
    """How strongly each pixel takes the Siamese point colour (0–1)."""
    x, y = rig_grid(size)
    edge = lambda distance, soft: 1 - smoothstep(-soft, soft, distance)
    ears = np.maximum(
        edge(np.hypot(x - 100, y - 222) - 128, 46),
        edge(np.hypot(x - 763, y - 85) - 150, 50),
    )
    # The mask covers the muzzle and rises in a narrow bridge between the eyes.
    muzzle = ellipse_distance(x, y, 505, 657, 140, 86)
    bridge = ellipse_distance(x, y, 505, 582, 46, 100)
    mask = edge(smooth_union(muzzle, bridge, 34), 20)
    # The raised tail, split from the torso along the rig's tail gap
    # (see body_pose in rig/src/main.rs), darkens along its length.
    gap = 694 - np.maximum(y - 735, 0) * 0.17
    tail_side = smoothstep(gap - 8, gap + 8, x) * smoothstep(722, 742, y) * (1 - smoothstep(1012, 1032, y))
    base = np.array((700.0, 1010.0))
    tip = np.array((776.0, 745.0))
    axis = tip - base
    along = ((x - base[0]) * axis[0] + (y - base[1]) * axis[1]) / (axis @ axis)
    tail = tail_side * smoothstep(0.22, 0.68, along)
    feet = smoothstep(1138, 1175, y)
    return np.clip(np.maximum.reduce([ears, mask, tail, feet]), 0, 1)


def siamese_fur(size):
    """Cream fur with soft seal-brown points, as an RGB float array."""
    cream = np.array((247, 234, 210), dtype=np.float32)
    seal = np.array((86, 57, 44), dtype=np.float32)
    weight = siamese_points(size)[..., None] ** 0.92
    return cream * (1 - weight) + seal * weight


def recolor(cel, fur):
    """Replace the yellow fur of `cel` with `fur` (an RGB array of the same
    size), keeping the ink, the eye whites and their antialiased edges."""
    pixels = np.asarray(cel, dtype=np.float32)
    rgb = pixels[..., :3]
    ink = np.array(INK, dtype=np.float32)
    # Each pixel mixes yellow fur, ink and white. Solve for the fur and white
    # shares; ink takes the rest.
    basis = np.stack([np.array(YELLOW_FUR) - ink, np.array(WHITE) - ink], axis=1).astype(np.float32)
    shares = (rgb - ink).reshape(-1, 3) @ np.linalg.pinv(basis).T
    shares = np.clip(shares, 0, 1)
    total = shares.sum(axis=1, keepdims=True)
    shares = np.where(total > 1, shares / np.maximum(total, 1e-6), shares).reshape(*rgb.shape[:2], 2)
    fur_share = shares[..., :1]
    white_share = shares[..., 1:]
    colour = fur * fur_share + np.array(WHITE) * white_share + ink * (1 - fur_share - white_share)
    out = np.concatenate([np.clip(colour, 0, 255), pixels[..., 3:]], axis=2)
    return Image.fromarray(np.round(out).astype(np.uint8), "RGBA")


def eye_regions():
    erased = Image.new("L", RIG_SIZE)
    erase_draw = ImageDraw.Draw(erased)
    erase_draw.polygon([
        (145, 467), (177, 445), (239, 440), (350, 439), (452, 438), (483, 441),
        (499, 458), (501, 510), (481, 562), (452, 615), (413, 645), (360, 674),
        (309, 683), (253, 677), (211, 662), (175, 633), (151, 587), (144, 536),
    ], fill=255)
    erase_draw.polygon([
        (516, 463), (549, 444), (600, 435), (669, 413), (738, 399), (799, 385),
        (829, 381), (852, 403), (854, 470), (849, 523), (829, 576), (799, 619),
        (764, 651), (721, 668), (668, 666), (621, 654), (583, 634), (554, 603),
        (533, 572), (519, 530),
    ], fill=255)
    return erased


def sclera_mask():
    sclera = Image.new("L", RIG_SIZE)
    sclera_draw = ImageDraw.Draw(sclera)
    sclera_draw.polygon([
        (181, 479), (194, 472), (257, 468), (365, 466), (465, 464), (473, 476),
        (471, 504), (461, 537), (446, 568), (420, 600), (387, 626), (353, 644),
        (314, 654), (276, 657), (246, 653), (222, 640), (203, 624), (189, 599),
        (179, 569), (175, 538), (175, 507),
    ], fill=255)
    sclera_draw.polygon([
        (539, 474), (549, 466), (584, 454), (625, 447), (718, 426), (767, 412),
        (805, 406), (817, 407), (827, 423), (831, 451), (826, 485), (814, 527),
        (799, 563), (779, 595), (751, 620), (718, 636), (678, 642), (644, 637),
        (615, 627), (590, 606), (570, 582), (554, 557), (542, 526), (536, 497),
    ], fill=255)
    return sclera


# The pupils of the original cel. A skin with irises paints them as irises.
PUPILS = [(259, 421, 455, 615), (566, 405, 752, 605)]


def solid_pupils():
    pupils = Image.new("L", RIG_SIZE)
    pupil_draw = ImageDraw.Draw(pupils)
    for box in PUPILS:
        pupil_draw.ellipse(box, fill=255)
    return pupils


def iris_pupils():
    """Green levels read by app/model.js: 0.35 for the dark iris rim, 0.5 for
    the iris and 1 for the slit-shaped pupil."""
    pupils = Image.new("L", RIG_SIZE)
    pupil_draw = ImageDraw.Draw(pupils)
    for left, top, right, bottom in PUPILS:
        pupil_draw.ellipse((left, top, right, bottom), fill=90)
        pupil_draw.ellipse((left + 13, top + 13, right - 13, bottom - 13), fill=128)
        cx, cy = (left + right) / 2, (top + bottom) / 2
        pupil_draw.ellipse((cx - 37, cy - 58, cx + 37, cy + 58), fill=255)
    return pupils


def paint_eyes(head, eye_map, iris, iris_rim):
    """Paints the eyes the way app/model.js draws them at rest, for the static
    portrait shown before the model starts."""
    levels = np.asarray(eye_map, dtype=np.float32) / 255
    sclera, pupil = levels[..., :1], levels[..., 1:2]
    white = np.array((252, 251, 249), dtype=np.float32)
    ink = np.array(INK, dtype=np.float32)
    iris_share = smoothstep(0.1, 0.25, pupil)
    rim_share = iris_share * (1 - smoothstep(0.4, 0.47, pupil))
    core = smoothstep(0.65, 0.85, pupil)
    x, y = rig_grid(RIG_SIZE)
    glint = np.zeros(RIG_SIZE[::-1], dtype=np.float32)
    for left, top, right, bottom in PUPILS:
        cx, cy = (left + right) / 2, (top + bottom) / 2
        glint = np.maximum.reduce([
            glint,
            1 - smoothstep(13.5, 16.5, np.hypot(x - cx + 31, y - cy + 25)),
            1 - smoothstep(5, 7.5, np.hypot(x - cx - 31, y - cy - 42)),
        ])
    glint = glint[..., None] * iris_share
    colour = iris * (1 - rim_share) + iris_rim * rim_share
    eye = white * (1 - iris_share) + colour * iris_share
    eye = eye * (1 - core) + ink * core
    eye = eye * (1 - glint) + white * glint
    pixels = np.asarray(head, dtype=np.float32)
    pixels[..., :3] = pixels[..., :3] * (1 - sclera) + eye * sclera
    return Image.fromarray(np.round(pixels).astype(np.uint8), "RGBA")


def build_skin(name, cel, fur, pupils, irises=None):
    """Writes `<name>.png`, `<name>-base.png` and `<name>-gaze.png`.

    `fur` maps an image size to the fur colour behind the ink, as an RGB
    array. It fills the eyes on the clean cel under the animated eyes.
    `irises` are the iris and iris-rim colours from app/skins.js, if the skin
    has any; the portrait then shows them too.
    """
    head = cel.resize(RIG_SIZE, Image.Resampling.LANCZOS)
    alpha = head.getchannel("A")
    interior = alpha.point(lambda value: 255 if value >= 224 else 0).filter(ImageFilter.MinFilter(27))
    erase_mask = ImageChops.multiply(eye_regions(), interior).filter(ImageFilter.GaussianBlur(1.15))
    fill = Image.fromarray(np.round(fur(RIG_SIZE)).astype(np.uint8), "RGB").convert("RGBA")
    clean_cel = Image.composite(fill, head, erase_mask)
    clean_cel.putalpha(alpha)
    clean_cel.resize(TEXTURE_SIZE, Image.Resampling.LANCZOS).save(ASSETS / f"{name}-base.png", optimize=True)

    # Red clips the eye white, green holds the pupils, and blue holds the outline.
    sclera = sclera_mask()
    outline = sclera.filter(ImageFilter.MaxFilter(19))
    eye_map = Image.merge("RGB", (sclera, pupils, outline)).filter(ImageFilter.GaussianBlur(0.8))
    eye_map.resize(TEXTURE_SIZE, Image.Resampling.LANCZOS).save(ASSETS / f"{name}-gaze.png", optimize=True)

    portrait = paint_eyes(head, eye_map, *irises).resize(TEXTURE_SIZE, Image.Resampling.LANCZOS) if irises \
        else cel.resize(TEXTURE_SIZE, Image.Resampling.LANCZOS)
    portrait.save(ASSETS / f"{name}.png", optimize=True)


def flat_fur(colour):
    return lambda size: np.broadcast_to(np.array(colour, dtype=np.float32), (size[1], size[0], 3))


yellow = Image.open(ART / "yellow-cat-cel.png").convert("RGBA")
build_skin("yellow-cat", yellow, flat_fur(YELLOW_FUR), solid_pupils())
siamese = recolor(yellow, siamese_fur(yellow.size))
# Match `eyes` for the Siamese skin in app/skins.js.
siamese_irises = (np.array((0.38, 0.66, 0.9)) * 255, np.array((0.13, 0.33, 0.6)) * 255)
build_skin("siamese-cat", siamese, siamese_fur, iris_pupils(), siamese_irises)

# Keep the face readable in the 16 px tray icon.
icon = Image.new("RGBA", (1024, 1024))
tile = Image.new("L", icon.size)
ImageDraw.Draw(tile).rounded_rectangle((52, 52, 971, 971), radius=174, fill=255)
draw = ImageDraw.Draw(icon)
draw.rounded_rectangle((52, 52, 971, 971), radius=174, fill="#221813")
draw.rounded_rectangle((77, 77, 946, 946), radius=151, fill="#fff4d7")
face = ImageOps.contain(yellow.crop((72, 60, 948, 950)), (818, 831), Image.Resampling.LANCZOS)
icon.alpha_composite(face, ((icon.width - face.width) // 2, 161))
draw.rounded_rectangle((52, 52, 971, 971), radius=174, outline="#221813", width=25)
icon.putalpha(tile)
icon.save(ASSETS / "AppIcon.icns")
icon.save(ASSETS / "AppIcon.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
