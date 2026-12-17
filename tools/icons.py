"""PNG- und ICO-Dateien aus Variante A erzeugen. Nur bei Änderungen am Logo nötig."""
from io import BytesIO
from pathlib import Path

from cairosvg import svg2png
from PIL import Image

icons = Path(__file__).resolve().parents[1] / 'Wetterkiek/skins/Wetterkiek/icons'
svg = (icons / 'favicon.svg').read_bytes()


def render(size, margin=0):
    width = (size - 2 * margin) * 4
    raw = svg2png(bytestring=svg, output_width=width, output_height=width)
    image = Image.new('RGB', (4 * size, 4 * size), 'white')
    image.paste(Image.open(BytesIO(raw)), (4 * margin, 4 * margin))
    return image.resize((size, size), Image.Resampling.LANCZOS)


render(48).convert('RGBA').save(icons / 'favicon.ico', sizes=[(n, n) for n in (16, 32, 48)],
                                bitmap_format='bmp')
render(180).save(icons / 'apple-touch-icon.png', optimize=True)
for size in (192, 512):
    render(size).save(icons / f'icon-{size}.png', optimize=True)
# Auch unter einer kreisförmigen Maske bleibt das Motiv im mittleren 80-%-Kreis.
render(512, margin=56).save(icons / 'maskable-512.png', optimize=True)
