from math import gcd
from os import getenv
from Crypto.Util.number import *

BITS = 1024
LEAK_BITS = 280
E_BITS = BITS // 12
MASK = (1 << LEAK_BITS) - 1

with open("flag.txt", "rb") as f:
    FLAG = f.read().strip()

def generate():
    while True:
        p = getPrime(BITS // 2)
        q = getPrime(BITS // 2)

        N = p * q
        if N.bit_length() != BITS:
            continue

        e = getRandomNBitInteger(E_BITS)

        phi = (p - 1)*(q - 1)
        if gcd(e, phi) != 1:
            continue

        d = pow(e, -1, phi)
        dp = d % (p - 1)
        dq = d % (q - 1)

        k = (e * dp - 1) // (p - 1)
        l = (e * dq - 1) // (q - 1)

        if gcd(e * (1 << LEAK_BITS), k * N) != 1:
            continue

        l_dp = dp & MASK
        l_dq = dq & MASK

        return N, e, l_dp, l_dq

def main():
    N, e, l_dp, l_dq = generate()

    m = bytes_to_long(FLAG)

    ct = pow(m, e, N)

    print(f"N = {N}")
    print(f"e = {e}")
    print(f"l_dp = {l_dp}")
    print(f"l_dq = {l_dq}")
    print(f"ct = {ct}")

if __name__ == "__main__":
    main()
