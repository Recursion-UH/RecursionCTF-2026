#!/usr/bin/env python3
"""Reference solver for Mesin Kopi v2 (works from the tables in mesin_kopi.c)."""
import re, sys
src = open(sys.argv[1] if len(sys.argv) > 1 else "mesin_kopi.c").read()
def table(name):
    m = re.search(rf"{name}\[[^\]]*\]\s*=\s*\{{(.*?)\}};", src, re.S)
    return [int(v) for v in m.group(1).replace("\n", " ").split(",")]
T_M, E_M, F_C = table("T_M"), table("E_M"), table("F_C")
M32 = 0xFFFFFFFF
ror8 = lambda v, n: ((v >> n) | (v << (8 - n))) & 0xFF

# 0) undo the LCG mask on the two target tables
y = 0xC0FFEE11
def mask():
    global y
    y = (y * 1103515245 + 12345) & M32
    return (y >> 16) & 0xFF
T = [v ^ mask() for v in T_M]
E = [v ^ mask() for v in E_M]

# 1) stage 1: invert the rolling state byte by byte
s, S1 = 0x5A, []
for i, tv in enumerate(T):
    S1.append(ror8((tv - (i * 7 + 1)) & 0xFF, 3) ^ s)
    s = tv
S1 = bytes(S1)

# 2) stage 2: depends on stage 1
S2 = bytes(v ^ S1[j % 16] ^ ((j * 3) & 0xFF) for j, v in enumerate(E))

# 3) stage 3: key stream seeded from FNV-1a(S2 || S1)
h = 2166136261
for c in S2 + S1:
    h = ((h ^ c) * 16777619) & M32
x, flag = h, bytearray()
for c in F_C:
    x = (x * 1664525 + 1013904223) & M32
    flag.append(c ^ (x >> 24))

print("stage1:", S1.decode()); print("stage2:", S2.decode()); print("flag  :", flag.decode())
