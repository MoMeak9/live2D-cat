"""Prepare the background cat and app icons from the original cel artwork.

The keyboard, mouse pad and mouse are drawn by app/desk-props.js.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent
ART = ROOT / "art"
ASSETS = ROOT.parent / "app" / "assets"

cat = Image.open(ART / "yellow-cat-cel.png").convert("RGBA")
texture_size = (820, 1024)
cat.resize(texture_size, Image.Resampling.LANCZOS).save(ASSETS / "yellow-cat.png", optimize=True)

# Trace the eyes in the rig's 1025 × 1280 coordinates. Use a clean cel under
# the animated eyes so compressed eyelids don't stretch the original ink.
rig_size = (1025, 1280)
head = cat.resize(rig_size, Image.Resampling.LANCZOS)
erased = Image.new("L", rig_size)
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
alpha = head.getchannel("A")
interior = alpha.point(lambda value: 255 if value >= 224 else 0).filter(ImageFilter.MinFilter(27))
erase_mask = ImageChops.multiply(erased, interior).filter(ImageFilter.GaussianBlur(1.15))
clean_cel = Image.composite(Image.new("RGBA", rig_size, (253, 194, 1, 255)), head, erase_mask)
clean_cel.putalpha(alpha)
clean_cel.resize(texture_size, Image.Resampling.LANCZOS).save(
    ASSETS / "yellow-cat-base.png", optimize=True
)

# Red clips the eye white, green holds the pupils, and blue holds the outline.
sclera = Image.new("L", rig_size)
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
pupils = Image.new("L", rig_size)
pupil_draw = ImageDraw.Draw(pupils)
pupil_draw.ellipse((259, 421, 455, 615), fill=255)
pupil_draw.ellipse((566, 405, 752, 605), fill=255)
outline = sclera.filter(ImageFilter.MaxFilter(19))
eye_map = Image.merge("RGB", (sclera, pupils, outline)).filter(ImageFilter.GaussianBlur(0.8))
eye_map.resize(texture_size, Image.Resampling.LANCZOS).save(
    ASSETS / "yellow-cat-gaze.png", optimize=True
)

# Keep the face readable in the 16 px tray icon.
icon = Image.new("RGBA", (1024, 1024))
tile = Image.new("L", icon.size)
ImageDraw.Draw(tile).rounded_rectangle((52, 52, 971, 971), radius=174, fill=255)
draw = ImageDraw.Draw(icon)
draw.rounded_rectangle((52, 52, 971, 971), radius=174, fill="#221813")
draw.rounded_rectangle((77, 77, 946, 946), radius=151, fill="#fff4d7")
face = ImageOps.contain(cat.crop((72, 60, 948, 950)), (818, 831), Image.Resampling.LANCZOS)
icon.alpha_composite(face, ((icon.width - face.width) // 2, 161))
draw.rounded_rectangle((52, 52, 971, 971), radius=174, outline="#221813", width=25)
icon.putalpha(tile)
icon.save(ASSETS / "AppIcon.icns")
icon.save(ASSETS / "AppIcon.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
