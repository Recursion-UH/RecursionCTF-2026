import os, re

HERE = os.path.dirname(os.path.abspath(__file__))

def decode(s, tokens):
    pat = "|".join(sorted(tokens, key=len, reverse=True))
    bits = "".join(tokens[t] for t in re.findall(pat, s))
    return bytes(int(bits[i:i+8], 2) for i in range(0, len(bits) - 7, 8))

def keystream(seed, n):
    s, out = seed, []
    for _ in range(n):
        s = (1664525 * s + 1013904223) % 2**32
        out.append((s >> 16) & 0xFF)
    return bytes(out)

with open(os.path.join(HERE, "..", "dist", "ondo.txt")) as f:
    raw = f.read()

b = decode(raw, {"u": "0", "ma": "1", "nma": "1"})
ct = decode(b.decode(), {"do": "0", "sun_no": "1"})

crib = b"RECURSION{"
need = [ct[i] ^ crib[i] for i in range(len(crib))]   # expected keystream bytes

for seed in range(2**24):
    s, ok = seed, True
    for want in need:
        s = (1664525 * s + 1013904223) % 2**32
        if ((s >> 16) & 0xFF) != want:
            ok = False
            break
    if ok:
        ks = keystream(seed, len(ct))
        print("seed:", seed)
        print("flag:", bytes(a ^ k for a, k in zip(ct, ks)).decode())
        break
else:
    print("no seed found")