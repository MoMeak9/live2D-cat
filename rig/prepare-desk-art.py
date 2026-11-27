"""Prepare the background cat and desk props from the original cel artwork."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
ART = ROOT / "art"
ASSETS = ROOT.parent / "app" / "assets"

props = Image.open(ART / "desk-props.png").convert("RGBA")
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
    prop.save(ASSETS / (name + ".png"), optimize=True)

cat = Image.open(ART / "siamese-cel.png").convert("RGBA")
cat.resize((820, 1024), Image.Resampling.LANCZOS).save(
    ASSETS / "siamese.png", optimize=True
)
