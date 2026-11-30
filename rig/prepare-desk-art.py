"""Prepare the background cat from the original cel artwork.

The keyboard, mouse pad and mouse are drawn by app/desk-props.js.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
ART = ROOT / "art"
ASSETS = ROOT.parent / "app" / "assets"

cat = Image.open(ART / "siamese-cel.png").convert("RGBA")
cat.resize((820, 1024), Image.Resampling.LANCZOS).save(
    ASSETS / "siamese.png", optimize=True
)
