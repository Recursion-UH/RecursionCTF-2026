import os
import re
from fractions import Fraction

from sympy import ZZ
from sympy.polys.matrices import DomainMatrix

HERE = os.path.dirname(os.path.abspath(__file__))

A = 17796740383821397977
C = 6010804443226993391
M = 2**64


def decode(s, tokens):
    pat = "|".join(sorted(tokens, key=len, reverse=True))
    bits = "".join(tokens[t] for t in re.findall(pat, s))
    return bytes(int(bits[i:i + 8], 2) for i in range(0, len(bits) - 7, 8))


def lll(rows):
    dm = DomainMatrix([[ZZ(v) for v in r] for r in rows], (len(rows), len(rows[0])), ZZ)
    return [[int(v) for v in r] for r in dm.lll().to_Matrix().tolist()]


def babai(B, t):
    n = len(B)
    Bf = [[Fraction(v) for v in r] for r in B]
    Bs = []
    for i in range(n):
        v = Bf[i][:]
        for j in range(i):
            mu = sum(x * y for x, y in zip(Bf[i], Bs[j])) / sum(x * x for x in Bs[j])
            v = [x - mu * y for x, y in zip(v, Bs[j])]
        Bs.append(v)
    b = [Fraction(v) for v in t]
    res = [Fraction(0)] * n
    for i in reversed(range(n)):
        c = round(sum(x * y for x, y in zip(b, Bs[i])) / sum(x * x for x in Bs[i]))
        b = [x - c * y for x, y in zip(b, Bf[i])]
        res = [x + c * y for x, y in zip(res, Bf[i])]
    return [int(v) for v in res]


def recover_state(h):
    """h = top bytes of s_1..s_n. Returns the full 64-bit s_1."""
    n = len(h)
    r = [((A * h[i] - h[i + 1]) * 2**56 + C) % M for i in range(n - 1)]
    p = [0]
    for i in range(n - 1):
        p.append((A * p[-1] + r[i]) % M)
    rows = [[pow(A, i, M) for i in range(n)]]
    for j in range(1, n):
        row = [0] * n
        row[j] = M
        rows.append(row)
    B = lll(rows)
    l = babai(B, [2**55 - pi for pi in p])
    x0 = p[0] + l[0]
    return h[0] * 2**56 + x0


def stream_from(s, n):
    out = []
    for _ in range(n):
        out.append((s >> 56) & 0xFF)
        s = (A * s + C) % M
    return bytes(out)


with open(os.path.join(HERE, "..", "dist", "ondo.txt")) as f:
    raw = f.read()

b = decode(raw, {"u": "0", "ma": "1", "nma": "1"})
ct = decode(b.decode(), {"do": "0", "sun_no": "1"})

crib = b"RECURSION{"
leak = [ct[i] ^ crib[i] for i in range(len(crib))]
s1 = recover_state(leak)
ks = stream_from(s1, len(ct))
print("state s1:", hex(s1))
print("flag:", bytes(a ^ k for a, k in zip(ct, ks)).decode())