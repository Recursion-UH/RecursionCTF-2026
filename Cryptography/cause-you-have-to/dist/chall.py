#!/usr/bin/env python3
import random
import secrets
from pathlib import Path
from Crypto.Util.number import *

E = 37
HEHE_BITS = 128
PRIME_BITS = 1024
SUCCESS_MESSAGES = 2
HEHE_MOD = 1 << HEHE_BITS

def mm():
    while True:
        p = getPrime(PRIME_BITS)
        q = getPrime(PRIME_BITS)
        if p == q:
            continue
        phi = (p - 1) * (q - 1)
        if phi % E == 0:
            continue
        n = p * q
        if n.bit_length() == 2 * PRIME_BITS:
            return n

def pld(prng):
    a = (prng.getrandbits(126) << 2) | 1
    c = prng.getrandbits(HEHE_BITS) | 1
    return a, c

def main():
    with open("flag.txt", "rb") as f:
        FLAG = f.read().strip()

    flag = bytes_to_long(FLAG)

    n = mm()
    prng = random.Random(secrets.randbits(256))

    print("="*15, "Can you solve it?", "="*15)
    print(f"e = {E}")

    mask = prng.getrandbits(1024)
    message = flag + mask
    hehe_state = prng.getrandbits(HEHE_BITS)
    haha, hihi = pld(prng)

    for _ in range(175):
        value = prng.getrandbits(HEHE_BITS)
        print(f"signed: {pow(value, E, n)}")
            
        try:
            trial = int(input("Guess the value: "))
        except (EOFError, ValueError):
            return

        if trial != value:
            print(f"Invalid Value, {value}")
        else:
            print(f"ciphertext: {pow(message, E, n)}")

        hehe_state = (haha * hehe_state + hihi) % HEHE_MOD
        message += hehe_state

    print("Good luck hehe")

if __name__ == "__main__":
    main()
