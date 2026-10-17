from pwn import *
from Crypto.Util.number import long_to_bytes
from sympy.ntheory.modular import crt
import re

context.log_level = "debug"
e = 3
NUM = 3

ns = []
cs = []

for i in range(NUM):
    io = process(["python", "-u", "chall.py"], cwd="../src")

    data = io.recvuntil(b"c =")
    data += io.recvline()

    n = int(re.search(rb"n = (\d+)", data).group(1))
    c = int(re.search(rb"c = (\d+)", data).group(1))

    ns.append(n)
    cs.append(c)

    io.close()

    print(f"n = {n}")
    print(f"c = {c}")

x, _ = crt(ns, cs)
x = int(x)

print(f"CRT result = {x}")

def integer_cube_root(n):
    lo = 0
    hi = 1 << ((n.bit_length() + 2) // 3)

    while lo <= hi:
        mid = (lo + hi) // 2
        v = mid ** 3

        if v < n:
            lo = mid + 1
        elif v > n:
            hi = mid - 1
        else:
            return mid

    return hi

m = integer_cube_root(x)

assert m ** 3 == x, "Cube root is not exact"

flag = long_to_bytes(m)

print(f"flag = {flag}")