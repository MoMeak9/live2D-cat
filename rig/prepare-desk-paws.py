"""Pack independently painted desk paw poses with a common front-toe pivot."""
import json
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

# These two paintings show the side of a reaching wrist and a relaxed curl.
# Their shoulder and toe landmarks determine the rigid attachment at runtime.
rests = Image.open(ROOT / "art" / "desk-rest-paws.png").convert("RGBA")
rest_atlas = Image.new("RGBA", (512, 256))
layouts = {}
for index, (name, bounds, root, tip) in enumerate([
    ("grip", (138, 47, 1046, 728), (880, 204), (245, 670)),
    ("curl", (316, 879, 728, 1310), (564, 961), (471, 1256)),
]):
    frame = rests.crop(bounds)
    scale = min(232 / frame.width, 232 / frame.height)
    frame = frame.resize(
        (round(frame.width * scale), round(frame.height * scale)),
        Image.Resampling.LANCZOS,
    )
    fade = Image.new("L", (1, frame.height))
    fade.putdata([round(255 * min(1, y / 41)) for y in range(frame.height)])
    frame.putalpha(ImageChops.multiply(frame.getchannel("A"), fade.resize(frame.size)))
    rest_atlas.alpha_composite(frame, (index * 256 + 12, 12))
    layouts[name] = {
        "column": index,
        "root": [round((root[0] - bounds[0]) * scale + 12, 2),
                 round((root[1] - bounds[1]) * scale + 12, 2)],
        "tip": [round((tip[0] - bounds[0]) * scale + 12, 2),
                round((tip[1] - bounds[1]) * scale + 12, 2)],
    }
rest_atlas.save(TARGET.with_name("desk-rest-paws.png"), optimize=True)
TARGET.with_name("desk-rest-paws.json").write_text(
    json.dumps(layouts, indent=2) + "\n", encoding="utf-8"
)

props = Image.open(ROOT / "art" / "desk-props.png").convert("RGBA")
middle = props.height // 2
for name, frame, size in [
    ("keyboard", (0, 0, props.width, middle), (620, 220)),
    ("desk-mouse", (0, middle, props.width, props.height), (256, 230)),
]:
    prop = props.crop(frame)
    left, top, right, bottom = prop.getchannel("A").point(
        lambda value: 255 if value >= 96 else 0
    ).getbbox()
    prop = prop.crop((left - 5, top - 5, right + 5, bottom + 5))
    prop.thumbnail(size, Image.Resampling.LANCZOS)
    prop.save(TARGET.with_name(name + ".png"), optimize=True)

cat = Image.open(ROOT / "art" / "siamese-cel.png").convert("RGBA")
cat.resize((820, 1024), Image.Resampling.LANCZOS).save(
    TARGET.with_name("siamese.png"), optimize=True
)
