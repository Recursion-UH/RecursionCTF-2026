#!/usr/bin/env python3
"""Reference solver. Usage: solver.py ./chall [--wrong-first]  |  solver.py HOST PORT [--wrong-first]"""
import re, socket, subprocess, sys
M64, M32 = (1 << 64) - 1, 0xFFFFFFFF
PHRASE = b"SoraTheStrongestBetweenTheSpirit1137"
FNV0 = 0xcbf29ce484222325

def fnv(data, h=FNV0):
    for b in data:
        h ^= b; h = (h * 0x100000001b3) & M64
    return h

class Rng:
    def __init__(self, nonce):
        self.s = fnv(nonce.encode(), fnv(PHRASE)) or 1
        for _ in range(3): self.nxt()
    def nxt(self):
        s = self.s
        s ^= (s << 21) & M64; s ^= s >> 35; s ^= (s << 4) & M64
        self.s = s
        return (s * 0xD6E8FEB86659FD93) & M64

def tribute(r):
    A, B, C = 2025, 1945, 1998
    D = 3000 + r.nxt() % 100000
    v1 = A ^ C ^ (r.nxt() & 255)
    v2 = B & D & (M32 - (r.nxt() & 255))
    v3 = A % (13 + r.nxt() % 7)
    sh = 11 + r.nxt() % 5
    v4 = (D << sh) & M32
    mu = 1 + r.nxt() % 3
    off = r.nxt() % 4001
    return ((v1 + v2 - v3 + v4 * mu + off) & M32) % 987654321

class Conn:
    def __init__(self, a):
        if a[0].startswith("."):
            self.p = subprocess.Popen(a[:1], stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0)
            self.r, self.w = self.p.stdout, self.p.stdin
        else:
            s = socket.create_connection((a[0], int(a[1])))
            self.r = s.makefile("rb", 0); self.w = s.makefile("wb", 0)
    def until(self, tok=b"> "):
        buf = b""
        while not buf.endswith(tok):
            c = self.r.read(1)
            if not c: break
            buf += c
        return buf
    def send(self, s): self.w.write(s.encode() + b"\n")

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    wrong_first = "--wrong-first" in sys.argv
    c = Conn(args)
    banner = c.until().decode()
    nonce = re.search(r"omen: ([0-9a-f]{8})", banner).group(1)
    r = Rng(nonce)
    for a in range(1, 4):
        want = tribute(r)
        if wrong_first and a == 1:
            c.send("0")
            for _ in range(5): r.nxt()
            c.until(); continue
        c.send(str(want)); break
    m = 3 + r.nxt() % 8
    rr = r.nxt() % 1001
    part1 = (want * m + rr) % 1000000007
    c.until()                       # stage 2 first prompt
    text = "i want to help"
    c.send(text)
    h = fnv(text.encode()) ^ (0 << 56)
    r.s = (r.s ^ h) or 1
    r.nxt(); r.nxt()
    c.until()
    expect = ((r.nxt() + part1) & M64) % 1000000007
    c.send(str(expect))
    c.until()                       # name prompt
    c.send("Tester")
    print(c.r.read().decode(errors="replace"))

main()
