"""Pack independently painted desk paw poses with a common front-toe pivot."""
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "art" / "desk-paw-poses.png"
TARGET = ROOT.parent / "app" / "assets" / "desk-paws.png"
CELL = 192
TOES = (96, 174)

sheet = Image.open(SOURCE).convert("RGBA")
split_x = sheet.width // 2
split_y = round(sheet.height * 0.446)
cells = [
    (0, 0, split_x, split_y),
    (split_x, 0, sheet.width, split_y),
    (0, split_y, split_x, sheet.height),
    (split_x, split_y, sheet.width, sheet.height),
]

atlas = Image.new("RGBA", (CELL * len(cells), CELL))
for index, (cell, paw_width) in enumerate(zip(cells, [105, 103, 109, 116], strict=True)):
    pose = sheet.crop(cell)
    alpha = pose.getchannel("A").point(lambda value: 255 if value >= 100 else 0)
    left, top, right, bottom = alpha.getbbox()
    side = alpha.crop((0, bottom - 40, pose.width, bottom - 15)).getbbox()
    toe_x = (side[0] + side[2]) / 2
    toe_y = bottom - 12

    # The desktop hides the upper legs. Retain only the short wrist and its
    # original painted fur direction, with a soft crop at the shoulder.
    crop_left, crop_top = left - 6, top + round((bottom - top) * 0.20)
    pose = pose.crop((crop_left, crop_top, right + 6, bottom + 6))
    scale = min(paw_width / (right - left), 158 / pose.height)
    pose = pose.resize(
        (round(pose.width * scale), round(pose.height * scale)),
        Image.Resampling.LANCZOS,
    )
    fade = Image.new("L", (1, pose.height))
    fade.putdata([round(255 * min(1, y / 20)) for y in range(pose.height)])
    pose.putalpha(ImageChops.multiply(pose.getchannel("A"), fade.resize(pose.size)))
    atlas.alpha_composite(pose, (
        index * CELL + TOES[0] - round((toe_x - crop_left) * scale),
        TOES[1] - round((toe_y - crop_top) * scale),
    ))
atlas.save(TARGET, optimize=True)
