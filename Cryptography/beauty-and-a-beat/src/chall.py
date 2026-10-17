from Crypto.Util.number import getPrime, bytes_to_long
from math import gcd
import os

with open("flag.txt", "r") as f:
    FLAG = f.read().strip()

e = 3
BITS = 2048
PAD_LEN = 256

def generate():
    p = getPrime(BITS)
    q = getPrime(BITS)

    n = p * q
    return n

def main():
    padding = 256
    message = b"\xff"*padding + FLAG.encode()
    m = bytes_to_long(message)

    print("Dukun Challenge(?)")
    print(f"e = {e}")
    n = generate()
    c = pow(m, e, n)

    print(f"n = {n}")
    print(f"c = {c}")

if __name__ == "__main__":
    main()