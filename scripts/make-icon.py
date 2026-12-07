"""Generate the application icon (multi-resolution .ico + PNG) with Pillow.

Pillow ships as a dependency of python-pptx, so no extra install is needed.
Deterministic: rerunning produces the same icon, keeping builds reproducible.
"""
from __future__ import annotations

import pathlib

from PIL import Image, ImageDraw

OUT_DIR = pathlib.Path(__file__).resolve().parents[1] / "desktop" / "assets"
SIZE = 1024


def gradient(size: int) -> Image.Image:
    """Small gradient, upscaled for a smooth result without numpy."""
    small = Image.new("RGB", (64, 64))
    start = (109, 92, 255)   # indigo
    end = (168, 85, 247)     # violet
    pixels = small.load()
    for y in range(64):
        for x in range(64):
            t = (x + y) / 126
            pixels[x, y] = tuple(int(start[i] + (end[i] - start[i]) * t) for i in range(3))
    return small.resize((size, size), Image.BICUBIC).convert("RGBA")


def main() -> None:
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    bg = gradient(SIZE)

    # Rounded-square mask with a comfortable margin for Windows icon grids.
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle((72, 72, SIZE - 72, SIZE - 72), radius=190, fill=255)
    canvas.paste(bg, (0, 0), mask)

    draw = ImageDraw.Draw(canvas)
    white = (255, 255, 255, 255)

    # Graduation-cap mark: a clean, legible glyph at 16 px.
    draw.polygon([(512, 292), (818, 410), (512, 528), (206, 410)], fill=white)
    draw.polygon([(206, 410), (512, 528), (512, 578), (206, 460)], fill=(255, 255, 255, 235))
    draw.polygon([(818, 410), (512, 528), (512, 578), (818, 460)], fill=(255, 255, 255, 235))
    # Tassel + band hint
    draw.rounded_rectangle((470, 520, 554, 706), radius=26, fill=white)
    draw.ellipse((438, 690, 586, 762), fill=white)

    # Spark: signals the AI layer.
    spark = [(742, 214), (764, 286), (836, 308), (764, 330), (742, 402), (720, 330), (648, 308), (720, 286)]
    draw.polygon(spark, fill=(255, 224, 130, 255))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    icon_path = OUT_DIR / "icon.ico"
    png_path = OUT_DIR / "icon.png"
    canvas.save(icon_path, sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
    canvas.resize((512, 512), Image.LANCZOS).save(png_path)
    print(f"icon written: {icon_path}")
    print(f"png written:  {png_path}")


if __name__ == "__main__":
    main()
