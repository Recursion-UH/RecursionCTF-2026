import os
import random

FLAG = b"RECURSION{me-cchakkuccha_me-cchakkuccha_yo--isayoisa_yo--isayoisa}"
SEED = 0x5EEDD0D0A11CE5ED

A = 17796740383821397977
C = 6010804443226993391
M = 2**64

def keystream(seed, n):
    s, out = seed, []
    for _ in range(n):
        s = (A * s + C) % M
        out.append((s >> 56) & 0xFF)
    return bytes(out)

def to_bits(b):
    return "".join(f"{x:08b}" for x in b)

def syl(bits, zero, ones):
    return "".join(zero if b == "0" else random.choice(ones) for b in bits)

ks = keystream(SEED, len(FLAG))
ct = bytes(a ^ b for a, b in zip(FLAG, ks))

stage_a = syl(to_bits(ct), "do", ["sun_no"])
stage_b = syl(to_bits(stage_a.encode()), "u", ["ma", "nma"])

here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "..", "dist", "ondo.txt"), "w") as f:
    f.write(stage_b)