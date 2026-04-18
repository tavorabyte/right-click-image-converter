#!/usr/bin/env python3
"""
generate_icons.py — creates professional PNG icons for the extension.
No external dependencies. Run from inside the extension directory:
    python3 generate_icons.py
"""

import os
import struct
import zlib


# ---------------------------------------------------------------------------
# Minimal PNG writer
# ---------------------------------------------------------------------------

def png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', crc)


def make_png(width: int, height: int, pixels: list) -> bytes:
    """Build a valid RGB PNG from a flat list of (r, g, b) tuples."""
    raw = bytearray()
    for y in range(height):
        raw.append(0)  # filter: None
        for x in range(width):
            raw += bytes(pixels[y * width + x])

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    png  = b'\x89PNG\r\n\x1a\n'
    png += png_chunk(b'IHDR', ihdr)
    png += png_chunk(b'IDAT', zlib.compress(bytes(raw), level=9))
    png += png_chunk(b'IEND', b'')
    return png


# ---------------------------------------------------------------------------
# Icon design
# ---------------------------------------------------------------------------
#
# Style: dark navy background, white image-frame border, dark interior.
# At 48px and 128px: a white downward-pointing arrow in the frame interior
# (indicating "save / download").
#

BG    = (22, 23, 40)     # #161728 — dark navy
FRAME = (228, 230, 240)  # near-white
INNER = (36, 38, 62)     # dark blue interior


def in_frame_border(x, y, size):
    """Return True if (x,y) falls on the white border of the image frame."""
    m = round(size * 0.175)           # outer margin (17.5% of size)
    t = max(1, round(size * 0.075))   # border thickness (7.5%)
    ox1, ox2 = m, size - m
    oy1, oy2 = m, size - m
    in_outer = ox1 <= x < ox2 and oy1 <= y < oy2
    ix1, ix2 = ox1 + t, ox2 - t
    iy1, iy2 = oy1 + t, oy2 - t
    in_inner = ix1 <= x < ix2 and iy1 <= y < iy2
    return in_outer and not in_inner, in_inner


def in_arrow(x, y, size):
    """Return True if (x,y) should be part of the downward arrow (48+px only)."""
    if size < 48:
        return False

    m = round(size * 0.175)
    t = max(1, round(size * 0.075))

    # Interior bounds
    ix1 = m + t
    ix2 = size - m - t
    iy1 = m + t
    iy2 = size - m - t

    cx = (ix1 + ix2) // 2
    cy = (iy1 + iy2) // 2

    # Arrow dimensions (proportional to size)
    stem_hw   = max(1, round(size * 0.035))   # stem half-width
    head_hw   = max(3, round(size * 0.115))   # arrowhead half-width at widest
    stem_top  = cy - round(size * 0.13)
    stem_bot  = cy + round(size * 0.01)
    head_tip  = cy + round(size * 0.14)

    # Vertical stem
    if stem_top <= y <= stem_bot and abs(x - cx) <= stem_hw:
        return True

    # Downward triangle (widest at top, point at bottom)
    if stem_bot < y <= head_tip:
        progress = (y - stem_bot) / max(1, head_tip - stem_bot)  # 0→1 top to tip
        hw = head_hw * (1.0 - progress)
        if abs(x - cx) <= hw:
            return True

    return False


def icon_pixel(x, y, size):
    on_border, in_interior = in_frame_border(x, y, size)
    if on_border:
        return FRAME
    if in_interior:
        return FRAME if in_arrow(x, y, size) else INNER
    return BG


# ---------------------------------------------------------------------------
# Generate
# ---------------------------------------------------------------------------

def main():
    os.makedirs('icons', exist_ok=True)
    for size in [16, 48, 128]:
        pixels = [icon_pixel(x, y, size) for y in range(size) for x in range(size)]
        data   = make_png(size, size, pixels)
        path   = f'icons/icon{size}.png'
        with open(path, 'wb') as f:
            f.write(data)
        print(f'Created {path}  ({len(data):,} bytes)')
    print('\nDone.')


if __name__ == '__main__':
    main()
