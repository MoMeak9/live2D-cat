"""Prepare the background cat and desk props from the original cel artwork."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
ART = ROOT / "art"
ASSETS = ROOT.parent / "app" / "assets"

props = Image.open(ART / "desk-props.png").convert("RGBA")
middle = props.height // 2
def crop_prop(prop):
    left, top, right, bottom = prop.getchannel("A").point(
        lambda value: 255 if value >= 96 else 0
    ).getbbox()
    return prop.crop((left - 5, top - 5, right + 5, bottom + 5))


keyboard = crop_prop(props.crop((0, 0, props.width, middle)))
keyboard.thumbnail((620, 220), Image.Resampling.LANCZOS)
keyboard.save(ASSETS / "keyboard.png", optimize=True)

mouse = crop_prop(Image.open(ART / "mouse-perspective.png").convert("RGBA"))
# Match the low tabletop viewpoint while keeping the inked front rim facing
# the viewer. Pose and contact markers then use the same projected image.
mouse_height = round(256 * mouse.height / mouse.width * 0.91)
mouse.resize((256, mouse_height), Image.Resampling.LANCZOS).save(
    ASSETS / "desk-mouse.png", optimize=True
)

cat = Image.open(ART / "siamese-cel.png").convert("RGBA")
cat.resize((820, 1024), Image.Resampling.LANCZOS).save(
    ASSETS / "siamese.png", optimize=True
)
