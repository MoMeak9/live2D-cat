"""Register the authored paw drawings and clean body to the Cubism texture."""
import json
from pathlib import Path
from statistics import median

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps


ROOT = Path(__file__).resolve().parent
ART = ROOT / "art"
ASSETS = ROOT.parent / "app" / "assets"
CELL = 384
PIVOT = (192, 20)
SHOULDERS = [(247, 655), (370, 655)]
DRAWING_SCALE = 0.61

original = Image.open(ASSETS / "siamese.png").convert("RGBA")
clean = Image.open(ART / "clean-body.png").convert("RGBA").resize(
    original.size, Image.Resampling.LANCZOS
)

# Replace only the area occupied by the original front legs. The tail, haunches,
# and outer hind paws come from the original texture.
foreleg_outline = [
    (169, 625), (431, 625), (464, 746), (441, 831), (414, 880),
    (425, 910), (443, 951), (442, 1007), (169, 1007), (166, 949),
    (184, 910), (198, 877), (172, 825), (145, 740),
]
cut = Image.new("L", original.size)
ImageDraw.Draw(cut).polygon(foreleg_outline, fill=255)
cut = cut.filter(ImageFilter.GaussianBlur(10))
# Keep the exact original pixels at the shared upper/lower Cubism mesh seam.
cut.paste(0, (0, 0, original.width, 601))
body = Image.composite(clean, original, cut)
body.save(ASSETS / "siamese-body.png", optimize=True)

# The first frame is taken from the original painting to match the seated pose.
# The other frames are independently painted silhouettes with the same scale.
poses = Image.open(ART / "foreleg-poses.png").convert("RGBA")
half = poses.width // 2
cells = [
    (half, 0, poses.width, half),      # curl
    (0, half, half, poses.height),    # short reach
    (0, 0, half, half),               # planted
    (half, half, poses.width, poses.height),  # full reach
]


def drawings():
    result = []
    for box in cells:
        part = poses.crop(box)
        alpha = part.getchannel("A")
        bounds = alpha.point(lambda value: 255 if value >= 96 else 0).getbbox()
        left, top, right, bottom = bounds
        # The center of the cream end is the shoulder pivot in every drawing.
        shoulder_rows = (
            alpha.crop((0, y, part.width, y + 1)).point(
                lambda value: 255 if value >= 96 else 0
            ).getbbox()
            for y in range(top + 12, top + 65, 4)
        )
        anchor_x = median((row[0] + row[2]) / 2 for row in shoulder_rows if row)
        image = part.crop((left - 6, top - 4, right + 6, bottom + 5))
        image = image.resize(
            (round(image.width * DRAWING_SCALE), round(image.height * DRAWING_SCALE)),
            Image.Resampling.LANCZOS,
        )
        fade = Image.new("L", (1, image.height))
        fade.putdata([round(255 * min(1, y / 53)) for y in range(image.height)])
        image.putalpha(ImageChops.multiply(image.getchannel("A"), fade.resize(image.size)))
        frame = Image.new("RGBA", (CELL, CELL))
        frame.alpha_composite(
            image, (PIVOT[0] - round((anchor_x - left + 6) * DRAWING_SCALE), PIVOT[1] - 3)
        )
        result.append(frame)
    return result


def seated_foreleg(side):
    mask = Image.new("L", original.size)
    ImageDraw.Draw(mask).polygon(foreleg_outline, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(6))
    # Follow the fur valley between the legs. Feather each inside edge and
    # overlap the original pixels at the join when both paws are seated.
    crease = [(0, 307), (648, 306), (701, 316), (758, 309), (834, 305),
              (907, 304), (948, 306), (974, 305), (1024, 301)]
    inside = Image.new("L", original.size)
    draw = ImageDraw.Draw(inside)
    for index, (y, x) in enumerate(crease[:-1]):
        end_y, end_x = crease[index + 1]
        for row in range(y, end_y):
            center = x + (end_x - x) * (row - y) / (end_y - y)
            if side == 0:
                draw.line((0, row, round(center) + 8, row), fill=255)
            else:
                draw.line((round(center) - 8, row, original.width, row), fill=255)
    mask = ImageChops.multiply(mask, inside.filter(ImageFilter.GaussianBlur(5)))
    frame = original.copy()
    frame.putalpha(ImageChops.multiply(original.getchannel("A"), mask))
    x, y = SHOULDERS[side]
    left, top = x - PIVOT[0], y - PIVOT[1]
    sleeve = frame.crop((left, top, left + CELL, top + CELL))
    fade = Image.new("L", (1, CELL))
    fade.putdata([round(255 * min(1, row / 32)) for row in range(CELL)])
    sleeve.putalpha(ImageChops.multiply(sleeve.getchannel("A"), fade.resize(sleeve.size)))
    return sleeve


def toe_center(frame):
    alpha = frame.getchannel("A").point(lambda value: 255 if value >= 160 else 0)
    bottom = alpha.getbbox()[3]
    y = bottom - 23
    left, _, right, _ = alpha.crop((0, y - 4, CELL, y + 5)).getbbox()
    return [round((left + right) / 2, 2), y]


generated = drawings()
atlas = Image.new("RGBA", (5 * CELL, 2 * CELL))
toe_centers = []
for side in range(2):
    poses = generated if side == 0 else [ImageOps.mirror(frame) for frame in generated]
    frames = [seated_foreleg(side), *poses]
    toe_centers.append([toe_center(frame) for frame in frames])
    for index, frame in enumerate(frames):
        atlas.alpha_composite(frame, (index * CELL, side * CELL))
atlas.save(ASSETS / "siamese-paws.png", optimize=True)
(ASSETS / "siamese-paws.json").write_text(
    json.dumps({"cellSize": CELL, "pivot": PIVOT, "toeCenters": toe_centers}, indent=2) + "\n",
    encoding="utf-8",
)
