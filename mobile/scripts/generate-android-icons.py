#!/usr/bin/env python3
"""Generate ScalePoint CRM Android launcher assets at the required densities."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BG = (0x0A, 0x16, 0x28, 255)
TEAL = (0x14, 0xB8, 0xA6)
LAUNCHER_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}
FOREGROUND_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}
SAFE_ZONE = 0.66


def read_png(path: Path) -> tuple[int, int, list[tuple[int, int, int, int]]]:
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a PNG")
    pos = 8
    width = height = None
    raw = b""
    color_type = None
    bit_depth = None
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
        elif ctype == b"IDAT":
            raw += chunk
        elif ctype == b"IEND":
            break
    if width is None or height is None or bit_depth != 8 or color_type not in (2, 6):
        raise ValueError(f"unsupported PNG format in {path}")
    decompressed = zlib.decompress(raw)
    bpp = 4 if color_type == 6 else 3
    stride = width * bpp
    rows: list[bytearray] = []
    offset = 0
    prev = bytearray(stride)
    for _ in range(height):
        filter_type = decompressed[offset]
        offset += 1
        row = bytearray(decompressed[offset : offset + stride])
        offset += stride
        if filter_type == 1:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + left) & 255
        elif filter_type == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 255
        elif filter_type == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev[i]) // 2)) & 255
        elif filter_type == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 255
        elif filter_type != 0:
            raise ValueError(f"unsupported PNG filter {filter_type} in {path}")
        rows.append(row)
        prev = row
    pixels: list[tuple[int, int, int, int]] = []
    for row in rows:
        for x in range(width):
            i = x * bpp
            if bpp == 4:
                pixels.append((row[i], row[i + 1], row[i + 2], row[i + 3]))
            else:
                pixels.append((row[i], row[i + 1], row[i + 2], 255))
    return width, height, pixels


def write_png(path: Path, width: int, height: int, pixels: list[tuple[int, int, int, int]]) -> None:
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(pixels[y * width + x])
    compressed = zlib.compress(bytes(raw), 9)

    def chunk(tag: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b""))


def is_teal(pixel: tuple[int, int, int, int]) -> bool:
    r, g, b, a = pixel
    if a < 16:
        return False
    # Keep the near-white snow caps. Recolor only the chromatic peak.
    if r >= 190 and g >= 190 and b >= 190:
        return False
    return r < 190 and g > r + 28 and b > r + 16 and g > 90


def recolor(pixel: tuple[int, int, int, int], keep_background: bool) -> tuple[int, int, int, int]:
    r, g, b, a = pixel
    if a < 8:
        return (0, 0, 0, 0)
    if is_teal(pixel):
        lum = (r + g + b) / (107 + 199 + 190)
        return (
            max(0, min(255, int(TEAL[0] * lum))),
            max(0, min(255, int(TEAL[1] * lum))),
            max(0, min(255, int(TEAL[2] * lum))),
            a,
        )
    if keep_background and r < 40 and g < 50 and b < 70:
        return BG
    return pixel


def resize(width: int, height: int, pixels: list[tuple[int, int, int, int]], size: int) -> list[tuple[int, int, int, int]]:
    out: list[tuple[int, int, int, int]] = []
    for y in range(size):
        src_y = min(height - 1, int((y + 0.5) * height / size))
        for x in range(size):
            src_x = min(width - 1, int((x + 0.5) * width / size))
            out.append(pixels[src_y * width + src_x])
    return out


def content_bbox(width: int, height: int, pixels: list[tuple[int, int, int, int]]) -> tuple[int, int, int, int]:
    min_x, min_y, max_x, max_y = width, height, -1, -1
    for y in range(height):
        for x in range(width):
            if pixels[y * width + x][3] > 16:
                min_x = min(min_x, x)
                min_y = min(min_y, y)
                max_x = max(max_x, x)
                max_y = max(max_y, y)
    if max_x < 0:
        return 0, 0, width - 1, height - 1
    return min_x, min_y, max_x, max_y


def fit_safe_zone(width: int, height: int, pixels: list[tuple[int, int, int, int]], canvas: int) -> list[tuple[int, int, int, int]]:
    min_x, min_y, max_x, max_y = content_bbox(width, height, pixels)
    crop_w = max_x - min_x + 1
    crop_h = max_y - min_y + 1
    target = max(1, int(canvas * SAFE_ZONE))
    scale = min(target / crop_w, target / crop_h)
    dest_w = max(1, int(round(crop_w * scale)))
    dest_h = max(1, int(round(crop_h * scale)))
    cropped = []
    for y in range(crop_h):
        for x in range(crop_w):
            cropped.append(pixels[(min_y + y) * width + (min_x + x)])
    scaled = resize(crop_w, crop_h, cropped, max(dest_w, dest_h))
    # resize() makes a square; rebuild exact dest size with nearest neighbor.
    fitted: list[tuple[int, int, int, int]] = []
    for y in range(dest_h):
        src_y = min(crop_h - 1, int((y + 0.5) * crop_h / dest_h))
        for x in range(dest_w):
            src_x = min(crop_w - 1, int((x + 0.5) * crop_w / dest_w))
            fitted.append(cropped[src_y * crop_w + src_x])
    out = [(0, 0, 0, 0)] * (canvas * canvas)
    ox = (canvas - dest_w) // 2
    oy = (canvas - dest_h) // 2
    for y in range(dest_h):
        for x in range(dest_w):
            out[(oy + y) * canvas + (ox + x)] = fitted[y * dest_w + x]
    return out


def composite_on_background(foreground: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int]]:
    out = []
    for pixel in foreground:
        if pixel[3] < 16:
            out.append(BG)
        else:
            alpha = pixel[3] / 255
            out.append(
                (
                    int(pixel[0] * alpha + BG[0] * (1 - alpha)),
                    int(pixel[1] * alpha + BG[1] * (1 - alpha)),
                    int(pixel[2] * alpha + BG[2] * (1 - alpha)),
                    255,
                )
            )
    return out


def circle_mask(pixels: list[tuple[int, int, int, int]], size: int) -> list[tuple[int, int, int, int]]:
    cx = cy = (size - 1) / 2
    radius = size / 2
    out = []
    for y in range(size):
        for x in range(size):
            dx = x - cx
            dy = y - cy
            pixel = pixels[y * size + x]
            if dx * dx + dy * dy > radius * radius:
                out.append((0, 0, 0, 0))
            else:
                out.append(pixel)
    return out


def main() -> None:
    src_fg = ROOT / "resources" / "icon-foreground.png"
    width, height, raw_fg = read_png(src_fg)
    recolored_fg = [recolor(pixel, keep_background=False) for pixel in raw_fg]
    master = fit_safe_zone(width, height, recolored_fg, 1024)
    write_png(ROOT / "resources" / "icon-foreground.png", 1024, 1024, master)
    write_png(ROOT / "resources" / "icon-background.png", 1024, 1024, [BG] * (1024 * 1024))
    launcher_master = composite_on_background(master)
    write_png(ROOT / "resources" / "icon.png", 1024, 1024, launcher_master)
    write_png(ROOT / "www" / "assets" / "icon-1024.png", 1024, 1024, launcher_master)
    write_png(ROOT / "www" / "assets" / "icon-512.png", 512, 512, resize(1024, 1024, launcher_master, 512))
    write_png(ROOT / "www" / "assets" / "icon-192.png", 192, 192, resize(1024, 1024, launcher_master, 192))

    android_res = ROOT / "android" / "app" / "src" / "main" / "res"
    resources_android = ROOT / "resources" / "android"
    for bucket, launcher_size in LAUNCHER_SIZES.items():
        fg_size = FOREGROUND_SIZES[bucket]
        fg = resize(1024, 1024, master, fg_size)
        launcher = resize(1024, 1024, launcher_master, launcher_size)
        round_icon = circle_mask(launcher, launcher_size)
        for dest_root in (android_res / bucket, resources_android / bucket):
            write_png(dest_root / "ic_launcher_foreground.png", fg_size, fg_size, fg)
            write_png(dest_root / "ic_launcher.png", launcher_size, launcher_size, launcher)
            write_png(dest_root / "ic_launcher_round.png", launcher_size, launcher_size, round_icon)
        print(f"{bucket}: launcher {launcher_size}px, foreground {fg_size}px")


if __name__ == "__main__":
    main()
