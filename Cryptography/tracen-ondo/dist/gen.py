import random

FLAG = b"RECURSION{fake_flag}"
SEED = random.getrandbits(64)

A = 6364136223846793005
C = 1442695040888963407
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

open("ondo.txt", "w").write(stage_b)
