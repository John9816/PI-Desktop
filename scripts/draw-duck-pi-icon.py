#!/usr/bin/env python3
"""Draw the duck-pi brand icon and every raster derivative.

The duck is drawn with Pillow at 4x and downsampled, so no SVG renderer is
needed. Outputs:

  apps/desktop/build/icon_1024.png        canonical master (tile + duck)
  apps/desktop/build/logo_dark.png        1254px tile copy
  apps/desktop/build/tray-icon.png        tile cropped to fill the tray slot
  apps/desktop/src/assets/brand/logo-*.png  renderer brand marks (192px)
  apps/desktop/src/assets/home-mascot-*   duck mascot stills + bobbing GIFs
  docs/public/readme/logo.png             README logo (512px)
  docs/public/app-icon.png                docs nav icon (256px)
  docs/public/brand-mark.svg              vector mark for the docs site

Run scripts/make-icon.py afterwards for icon.ico / icon.png /
tray-icon-mac.png / icon.icns.
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "apps" / "desktop" / "build"
ASSETS = ROOT / "apps" / "desktop" / "src" / "assets"
DOCS_PUBLIC = ROOT / "docs" / "public"

S = 4  # supersample factor; design space is 1024


def _c(value: float) -> int:
    return int(round(value * S))


def _box(x0: float, y0: float, x1: float, y1: float) -> tuple[int, int, int, int]:
    return (_c(x0), _c(y0), _c(x1), _c(y1))


TEAL_TOP = (23, 128, 138, 255)
TEAL_BOTTOM = (10, 74, 84, 255)
DUCK = (255, 201, 60, 255)
BEAK = (245, 138, 42, 255)
BEAK_DARK = (224, 108, 24, 255)
INK = (32, 45, 54, 255)
BLUSH = (255, 138, 128, 110)
BADGE = (8, 56, 64, 255)


def draw_duck_head(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float,
                   blink: float = 0.0) -> None:
    """Front-facing duck head centred at (cx, cy) with radius r (design px)."""
    u = r / 285.0  # unit scale relative to the master drawing

    def pt(x: float, y: float) -> tuple[float, float]:
        return (cx + (x - 512) * u, cy + (y - 500) * u)

    def ellipse(x0, y0, x1, y1, fill):
        ax, ay = pt(x0, y0)
        bx, by = pt(x1, y1)
        draw.ellipse(_box(ax, ay, bx, by), fill=fill)

    # Head tuft: two feathers leaning right.
    for (x0, y0, x1, y1) in [(470, 168, 560, 300), (545, 185, 645, 305)]:
        ax, ay = pt(x0, y0)
        bx, by = pt(x1, y1)
        feather = Image.new("RGBA", (_c(bx - ax), _c(by - ay)), (0, 0, 0, 0))
        fd = ImageDraw.Draw(feather)
        fd.ellipse((0, 0, feather.width - 1, feather.height - 1), fill=DUCK)
        feather = feather.rotate(-28, resample=Image.BICUBIC, expand=True)
        draw._image.alpha_composite(  # noqa: SLF001 - same-canvas compositing
            feather, (_c(ax) - feather.width // 4, _c(ay) - feather.height // 4)
        )

    # Head.
    ellipse(512 - 285, 500 - 285, 512 + 285, 500 + 285, DUCK)

    # Blush, composited so its alpha blends instead of punching a hole.
    overlay = Image.new("RGBA", draw._image.size, (0, 0, 0, 0))  # noqa: SLF001
    od = ImageDraw.Draw(overlay)
    for x0, x1 in [(292, 408), (616, 732)]:
        ax, ay = pt(x0, 572)
        bx, by = pt(x1, 640)
        od.ellipse(_box(ax, ay, bx, by), fill=BLUSH)
    draw._image.alpha_composite(overlay)  # noqa: SLF001

    # Eyes (blink squeezes them shut).
    eye_h = 92 * (1.0 - 0.92 * blink)
    for ex in (405, 619):
        ellipse(ex - 33, 470 - eye_h / 2, ex + 33, 470 + eye_h / 2, INK)
        if blink < 0.5:
            ellipse(ex - 20, 432, ex + 8, 460, (255, 255, 255, 255))

    # Beak: lower half first, then the upper bill over it.
    ellipse(512 - 118, 618, 512 + 118, 728, BEAK_DARK)
    ellipse(512 - 158, 548, 512 + 158, 682, BEAK)
    # Smile line under the bill.
    ax, ay = pt(512 - 96, 636)
    bx, by = pt(512 + 96, 700)
    draw.arc(_box(ax, ay, bx, by), start=25, end=155,
             fill=BEAK_DARK, width=max(2, _c(9 * u)))
    # Nostrils.
    ellipse(512 - 58, 588, 512 - 34, 612, BEAK_DARK)
    ellipse(512 + 34, 588, 512 + 58, 612, BEAK_DARK)


def draw_pi_badge(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float) -> None:
    draw.ellipse(_box(cx - r, cy - r, cx + r, cy + r), fill=BADGE,
                 outline=(255, 255, 255, 255), width=_c(13))
    u = r / 118.0
    white = (255, 255, 255, 255)
    # Top bar of the pi glyph.
    draw.rounded_rectangle(
        _box(cx - 58 * u, cy - 54 * u, cx + 58 * u, cy - 22 * u),
        radius=_c(14 * u), fill=white,
    )
    # Legs, feet flaring slightly outward.
    for sign in (-1, 1):
        x = cx + sign * 38 * u
        draw.rounded_rectangle(
            _box(x - 15 * u, cy - 24 * u, x + 15 * u, cy + 56 * u),
            radius=_c(13 * u), fill=white,
        )
        draw.ellipse(
            _box(x - 15 * u, cy + 34 * u, x + 24 * u * sign + 15 * u, cy + 62 * u)
            if sign > 0 else
            _box(x - 24 * u - 15 * u, cy + 34 * u, x + 15 * u, cy + 62 * u),
            fill=white,
        )


def render_master() -> Image.Image:
    size = 1024 * S
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    # Tile with a vertical teal gradient, clipped to a squircle.
    gradient = Image.new("RGBA", (1, size))
    for y in range(size):
        t = y / (size - 1)
        gradient.putpixel((0, y), tuple(
            int(TEAL_TOP[i] + (TEAL_BOTTOM[i] - TEAL_TOP[i]) * t) for i in range(4)
        ))
    tile = gradient.resize((size, size))
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        _box(64, 64, 960, 960), radius=_c(224), fill=255
    )
    canvas.paste(tile, (0, 0), mask)

    # Water waves along the bottom of the tile.
    waves = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    wd = ImageDraw.Draw(waves)
    for base_y, alpha, amp in [(852, 70, 16), (900, 110, 20)]:
        points = [
            (_c(x), _c(base_y + amp * math.sin(x / 1024 * math.pi * 3)))
            for x in range(40, 985, 8)
        ]
        wd.line(points, fill=(255, 255, 255, alpha), width=_c(13), joint="curve")
    waves.putalpha(Image.composite(waves.getchannel("A"),
                                   Image.new("L", (size, size), 0), mask))
    canvas.alpha_composite(waves)

    draw = ImageDraw.Draw(canvas)
    draw_duck_head(draw, 512, 500, 285)
    draw_pi_badge(draw, 768, 768, 118)
    return canvas.resize((1024, 1024), Image.LANCZOS)


def render_mascot(blink: float = 0.0, bob: float = 0.0) -> Image.Image:
    """Duck head only, transparent, for the home mascot (design 512)."""
    size = 512 * S
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    # draw_duck_head works in 1024 design space; scale via a wrapper canvas.
    big = Image.new("RGBA", (1024 * S, 1024 * S), (0, 0, 0, 0))
    draw_duck_head(ImageDraw.Draw(big), 512, 500 + bob, 330, blink=blink)
    canvas.alpha_composite(big.resize((size, size), Image.LANCZOS))
    return canvas.resize((200, 200), Image.LANCZOS)


BRAND_MARK_SVG = """<svg width="32" height="32" viewBox="0 0 1024 1024" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="64" y="64" width="896" height="896" rx="224" fill="#0E5A64"/>
  <circle cx="512" cy="500" r="285" fill="#FFC93C"/>
  <ellipse cx="405" cy="470" rx="33" ry="46" fill="#202D36"/>
  <ellipse cx="619" cy="470" rx="33" ry="46" fill="#202D36"/>
  <ellipse cx="512" cy="615" rx="158" ry="67" fill="#F58A2A"/>
  <circle cx="768" cy="768" r="118" fill="#083840" stroke="white" stroke-width="13"/>
  <rect x="710" y="714" width="116" height="32" rx="14" fill="white"/>
  <rect x="715" y="744" width="30" height="80" rx="13" fill="white"/>
  <rect x="791" y="744" width="30" height="80" rx="13" fill="white"/>
</svg>
"""


def main() -> None:
    master = render_master()

    outputs: list[tuple[Image.Image, Path]] = [
        (master, BUILD / "icon_1024.png"),
        (master.resize((1254, 1254), Image.LANCZOS), BUILD / "logo_dark.png"),
        # Tray slot: tile cropped so the duck fills the frame.
        (master.crop((64, 64, 960, 960)).resize((512, 512), Image.LANCZOS),
         BUILD / "tray-icon.png"),
        (master.resize((192, 192), Image.LANCZOS),
         ASSETS / "brand" / "logo-light.png"),
        (master.resize((192, 192), Image.LANCZOS),
         ASSETS / "brand" / "logo-dark.png"),
        (master.resize((512, 512), Image.LANCZOS),
         DOCS_PUBLIC / "readme" / "logo.png"),
        (master.resize((256, 256), Image.LANCZOS),
         DOCS_PUBLIC / "app-icon.png"),
    ]
    still = render_mascot()
    outputs.append((still, ASSETS / "home-mascot-still-light.png"))
    outputs.append((still, ASSETS / "home-mascot-still-dark.png"))
    for image, path in outputs:
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, format="PNG", optimize=True)
        print(f"wrote {path.relative_to(ROOT)}")

    # Bobbing + one blink, 12 frames.
    frames = []
    for i in range(12):
        bob = -14 * math.sin(i / 12 * math.pi * 2)
        blink = 1.0 if i == 8 else 0.0
        frames.append(render_mascot(blink=blink, bob=bob))
    for name in ("home-mascot-light.gif", "home-mascot-dark.gif"):
        path = ASSETS / name
        frames[0].save(
            path, format="GIF", save_all=True, append_images=frames[1:],
            duration=110, loop=0, transparency=0, disposal=2,
        )
        print(f"wrote {path.relative_to(ROOT)}")

    svg_path = DOCS_PUBLIC / "brand-mark.svg"
    svg_path.write_text(BRAND_MARK_SVG)
    print(f"wrote {svg_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
