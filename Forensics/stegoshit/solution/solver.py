#!/usr/bin/env python3

import hashlib
import struct
import sys
import zlib
from pathlib import Path

# PNG pixel-data extraction (ISC SANS diary/33318 — TerminalFix technique)
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def extract_payload(png: bytes) -> bytes:
    if not png.startswith(PNG_SIGNATURE):
        raise ValueError("Not a PNG")

    pos, header, compressed = 8, None, bytearray()
    while pos < len(png):
        length = struct.unpack_from(">I", png, pos)[0]
        kind = png[pos + 4 : pos + 8]
        data = png[pos + 8 : pos + 8 + length]
        if kind == b"IHDR":
            header = struct.unpack(">IIBBBBB", data)
        elif kind == b"IDAT":
            compressed.extend(data)
        elif kind == b"IEND":
            break
        pos += 8 + length + 4  # length + kind + data + crc

    if header is None:
        raise ValueError("Missing IHDR")

    width, height, _depth, _ctype, _comp, _filt, _interlace = header
    stride = width * 4
    raw = zlib.decompress(bytes(compressed))

    pixels = bytearray()
    prev = bytearray(stride)
    for y in range(height):
        off = y * (stride + 1)
        ft = raw[off]
        row = bytearray(raw[off + 1 : off + 1 + stride])
        for i in range(stride):
            a = row[i - 4] if i >= 4 else 0
            b = prev[i]
            c = prev[i - 4] if i >= 4 else 0
            pred = (0, a, b, (a + b) // 2, _paeth(a, b, c))[ft]
            row[i] = (row[i] + pred) & 0xFF
        pixels.extend(row)
        prev = row

    payload_len = struct.unpack_from("<Q", pixels)[0]
    return bytes(pixels[8 : 8 + payload_len])


def main():
    dist = Path(__file__).resolve().parent.parent / "dist"
    if not dist.exists():
        dist = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")

    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent / "recovered"

    part1 = extract_payload((dist / "artifact_1.png").read_bytes())
    part2 = extract_payload((dist / "artifact_2.png").read_bytes())
    binary = part1 + part2

    out.write_bytes(binary)
    out.chmod(0o755)

    print(f"Recovered: {out}")
    print(f"Size: {len(binary)} bytes")
    print(f"SHA256: {hashlib.sha256(binary).hexdigest()}")

    magic = binary[:4]
    if magic in (b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe"):
        print("valid mach-o")


if __name__ == "__main__":
    main()

# tinggal reverse binary itu cuma xor aja ntar dapet payload base64 dan di decode!