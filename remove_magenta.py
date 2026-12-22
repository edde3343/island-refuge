#!/usr/bin/env python3
"""Remove #FF00FF magenta background, apply despill, crop margins, and export portrait."""
import sys
from pathlib import Path
from PIL import Image


def remove_magenta(src_path: str, out_sprite: str, out_portrait: str, max_height: int = 256) -> None:
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    pixels = img.load()

    # First pass: key out magenta pixels with smooth alpha feather
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            # Distance from pure magenta / pink-ish JPEG artifacts
            # Magenta has high R, high B, low G
            magenta_score = min(r, b) - g
            if magenta_score > 110 and r > 150 and b > 140:
                pixels[x, y] = (0, 0, 0, 0)
            elif magenta_score > 45 and r > 120 and b > 110:
                # Feather edge and despill
                t = max(0.0, min(1.0, (magenta_score - 45) / 65.0))
                new_a = int(a * (1.0 - t))
                # Despill: clamp R and B toward G slightly
                avg_rb = (r + b) * 0.5
                if avg_rb > g:
                    spill = (avg_rb - g) * (0.55 + 0.35 * t)
                    r = max(0, int(r - spill * 0.6))
                    b = max(0, int(b - spill * 0.7))
                pixels[x, y] = (r, g, b, new_a)

    # Crop to non-transparent bounding box with small padding
    bbox = img.getbbox()
    if not bbox:
        raise RuntimeError("No foreground pixels found after keying!")
    pad = 8
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(w, bbox[2] + pad)
    y1 = min(h, bbox[3] + pad)
    cropped = img.crop((x0, y0, x1, y1))

    # Resize sprite cleanly for fast canvas rendering
    cw, ch = cropped.size
    if ch > max_height:
        scale = max_height / ch
        sprite = cropped.resize((max(1, int(cw * scale)), max_height), Image.Resampling.LANCZOS)
    else:
        sprite = cropped

    Path(out_sprite).parent.mkdir(parents=True, exist_ok=True)
    sprite.save(out_sprite, "PNG", optimize=True)
    print(f"Saved sprite: {out_sprite} ({sprite.size[0]}x{sprite.size[1]})")

    # Export portrait (head + upper shoulders)
    pw = int(cw * 0.56)
    ph = pw
    px0 = max(0, int(cw * 0.25))
    py0 = max(0, int(ch * 0.0))
    px1 = min(cw, px0 + pw)
    py1 = min(ch, py0 + ph)
    portrait = cropped.crop((px0, py0, px1, py1)).resize((128, 128), Image.Resampling.LANCZOS)
    portrait.save(out_portrait, "PNG", optimize=True)
    print(f"Saved portrait: {out_portrait} (128x128)")


if __name__ == "__main__":
    src = sys.argv[1] if len(sys.argv) > 1 else "/home/antigravity/upload/23cbf385-80b9-417b-b853-8b293e507368/876839591_1797937623000891-wdr8ot.jpg"
    out_s = sys.argv[2] if len(sys.argv) > 2 else "/home/antigravity/island-refuge/assets/hero_idle.png"
    out_p = sys.argv[3] if len(sys.argv) > 3 else "/home/antigravity/island-refuge/assets/hero_portrait.png"
    remove_magenta(src, out_s, out_p)
