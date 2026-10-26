import random

FLAG = b"RECURSION{dododododo-sun_no do--sun_no??}"
SEED = 0xD0D0D0    # [REDACTED in the public copy]

def keystream(seed, n):
    s, out = seed, []
    for _ in range(n):
        s = (1664525 * s + 1013904223) % 2**32
        out.append((s >> 16) & 0xFF)
    return bytes(out)

def to_bits(b):
    return "".join(f"{x:08b}" for x in b)

def syl(bits, zero, ones):
    return "".join(zero if b == "0" else random.choice(ones) for b in bits)

ks = keystream(SEED, len(FLAG))
ct = bytes(a ^ b for a, b in zip(FLAG, ks))

# layer A: deterministic
stage_a = syl(to_bits(ct), "do", ["sun_no"])
# layer B: noisy homophones
stage_b = syl(to_bits(stage_a.encode()), "u", ["ma", "nma"])

open("ondo.txt", "w").write(stage_b)