#!/usr/bin/env python3
"""Draw the extension icons (two overlapping speech bubbles on a teal tile) without any dependencies."""
import os
import struct
import zlib

BG = (15, 118, 110)       # teal tile
FRONT = (255, 255, 255)   # first bubble
BACK = (153, 246, 228)    # second bubble
SS = 4                    # supersampling per axis


def rrect(px, py, x0, y0, x1, y1, r):
    """Signed distance to a rounded rectangle (negative inside)."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    hx, hy = (x1 - x0) / 2 - r, (y1 - y0) / 2 - r
    dx, dy = abs(px - cx) - hx, abs(py - cy) - hy
    ox, oy = max(dx, 0), max(dy, 0)
    return (ox * ox + oy * oy) ** 0.5 + min(max(dx, dy), 0) - r


def in_tri(px, py, a, b, c):
    def s(p, q, r):
        return (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1])
    p = (px, py)
    d1, d2, d3 = s(p, a, b), s(p, b, c), s(p, c, a)
    neg = d1 < 0 or d2 < 0 or d3 < 0
    pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (neg and pos)


def color_at(x, y):
    """x, y in 0..1. Returns RGBA."""
    if rrect(x, y, 0, 0, 1, 1, 0.22) > 0:
        return (0, 0, 0, 0)
    # back bubble (lower right) with tail pointing down-right
    back = rrect(x, y, 0.40, 0.40, 0.86, 0.76, 0.10) <= 0 or in_tri(x, y, (0.66, 0.74), (0.80, 0.74), (0.80, 0.88))
    # front bubble (upper left) with tail pointing down-left
    front = rrect(x, y, 0.14, 0.18, 0.62, 0.56, 0.11) <= 0 or in_tri(x, y, (0.22, 0.54), (0.36, 0.54), (0.20, 0.70))
    # thin gap around the front bubble so the two read as separate shapes
    halo = rrect(x, y, 0.11, 0.15, 0.65, 0.59, 0.14) <= 0 or in_tri(x, y, (0.19, 0.55), (0.40, 0.55), (0.17, 0.75))
    if front:
        return FRONT + (255,)
    if back and not halo:
        return BACK + (255,)
    return BG + (255,)


def render(size):
    rows = []
    for j in range(size):
        row = bytearray([0])
        for i in range(size):
            acc = [0, 0, 0, 0]
            for sj in range(SS):
                for si in range(SS):
                    c = color_at((i + (si + .5) / SS) / size, (j + (sj + .5) / SS) / size)
                    a = c[3]
                    acc[0] += c[0] * a
                    acc[1] += c[1] * a
                    acc[2] += c[2] * a
                    acc[3] += a
            a = acc[3]
            if a:
                row += bytes([round(acc[0] / a), round(acc[1] / a), round(acc[2] / a), round(a / (SS * SS))])
            else:
                row += bytes(4)
        rows.append(bytes(row))
    return png(size, size, b''.join(rows))


def png(w, h, raw):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9))
            + chunk(b'IEND', b''))


if __name__ == '__main__':
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'extension', 'icons')
    os.makedirs(out, exist_ok=True)
    for size in (16, 32, 48, 128):
        with open(os.path.join(out, f'icon{size}.png'), 'wb') as f:
            f.write(render(size))
        print(f'icons/icon{size}.png')
