#!/usr/bin/env python3
from hashlib import sha512
import random

P = 2**521 - 1

def main():
    flag = open("flag.txt", "rb").read().strip()
    k = random.randrange(1, P)
    x = random.randrange(1, P)

    st = []
    for _ in range(random.randint(6,7)):
        x = (1 + k * pow(x, -1, P)) % P
        st.append(x)

    six = [v >> 150 for v in st]
    seven = sha512(b"".join(v.to_bytes(67, "big") for v in st)).digest()
    eight = bytes(x ^ y for x, y in zip(flag, seven))

    print(f"six = {six}")
    print(f"eight = '{eight.hex()}'")

if __name__ == "__main__":
    main()