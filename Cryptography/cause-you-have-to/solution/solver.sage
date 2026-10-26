#!/usr/bin/env sage -python
import re
import sys
from math import gcd
from pwn import context, process, remote
from randcrack import RandCrack
from sage.all import Integer, PolynomialRing, Zmod
from Crypto.Util.number import long_to_bytes

context.log_level = "debug"

SAMPLES = 156 
OTP_BITS = 128
LCG_MOD = 1 << 128
E = 37
PRE_OTP_WORDS = 44  # mask(32) + state(4) + lcg-a(4) + lcg=c(4)

def parse_int(pattern, blob):
    match = re.search(pattern, blob)
    if not match:
        raise ValueError(f"Could not parse {pattern!r} from {blob!r}")
    return int(match.group(1))

def get_round(io):
    blob = io.recvuntil(b"Guess the value: ")
    signature = parse_int(rb"signed:\s*(\d+)", blob)
    return signature

def recover_lcg_and_mask(data_values):
    rc_back = RandCrack()
    for data in data_values:
        for j in range(4):
            rc_back.submit((data >> (32 * j)) & 0xffffffff)

    rc_back.offset(-(SAMPLES * 4))
    rc_back.offset(-PRE_OTP_WORDS)

    mask = rc_back.predict_getrandbits(1024)
    lcg_state = rc_back.predict_getrandbits(128)
    lcg_a = (rc_back.predict_getrandbits(126) << 2) | 1
    lcg_c = rc_back.predict_getrandbits(128) | 1

    data_pred = rc_back.predict_getrandbits(128)
    if data_pred != data_values[0]:
        raise RuntimeError(
            "Predicted OTP does not match"
        )

    return mask, lcg_state, lcg_a, lcg_c

def recover_modulus(data_values, signatures):
    n = 0
    for data, signature in zip(data_values, signatures):
        n = gcd(n, pow(data, E) - signature)
    if n <= 1:
        raise RuntimeError("GCD did not produce an RSA modulus candidate")
    return Integer(n)

def _polynomial_hgcd(ring, a0, a1):
    assert a1.degree() < a0.degree()

    if a1.degree() <= a0.degree() / 2:
        return 1, 0, 0, 1

    m = a0.degree() // 2
    b0 = ring(a0.list()[m:])
    b1 = ring(a1.list()[m:])
    R00, R01, R10, R11 = _polynomial_hgcd(ring, b0, b1)
    d = R00 * a0 + R01 * a1
    e = R10 * a0 + R11 * a1
    if e.degree() < m:
        return R00, R01, R10, R11

    q, f = d.quo_rem(e)
    g0 = ring(e.list()[m // 2:])
    g1 = ring(f.list()[m // 2:])
    S00, S01, S10, S11 = _polynomial_hgcd(ring, g0, g1)
    return S01 * R00 + (S00 - q * S01) * R10, S01 * R01 + (S00 - q * S01) * R11, S11 * R00 + (S10 - q * S11) * R10, S11 * R01 + (S10 - q * S11) * R11

def fast_polynomial_gcd(a0, a1):
    assert a0.parent() == a1.parent()

    if a0.degree() == a1.degree():
        if a1 == 0:
            return a0
        a0, a1 = a1, a0 % a1
    elif a0.degree() < a1.degree():
        a0, a1 = a1, a0

    assert a0.degree() > a1.degree()
    ring = a0.parent()

    while True:
        _, r = a0.quo_rem(a1)
        if r == 0:
            return a1.monic()

        R00, R01, R10, R11 = _polynomial_hgcd(ring, a0, a1)
        b0 = R00 * a0 + R01 * a1
        b1 = R10 * a0 + R11 * a1
        if b1 == 0:
            return b0.monic()

        _, r = b0.quo_rem(b1)
        if r == 0:
            return b1.monic()

        a0 = b1
        a1 = r

def franklin_reiter(n, e, c1, c2, delta):
    R = Zmod(n)["x"]
    x = R.gen()

    f1 = x
    f2 = x + R(delta)

    g1 = f1**e - R(c1)
    g2 = f2**e - R(c2)

    g = -fast_polynomial_gcd(g1, g2).monic()
    return int(g[0]) % int(n)

io = process(["python", "-u", "chall.py"], cwd="../src")
data_values = []
signatures = []

for i in range(SAMPLES):
    signatures.append(get_round(io))
    io.sendline(str(i).encode())
    line = io.recvline()
    data = parse_int(rb"Invalid Value,\s*(\d+)", line)
    data_values.append(data)
    print(f"OTP {i + 1}/{SAMPLES} collected")

print("Recovering mask and LCG parameters")
mask, lcg_state, lcg_a, lcg_c = recover_lcg_and_mask(data_values)
print(f"mask = {mask}")
print(f"lcg_state = {lcg_state}")
print(f"lcg_a = {lcg_a}")
print(f"lcg_c = {lcg_c}")

print("Recovering RSA modulus from dataset pairs")
n = recover_modulus(data_values, signatures)
print(f"N bit length = {int(n).bit_length()}")
if int(n).bit_length() != 2048:
    print("Expected a 2048-bit modulus")

rc_forward = RandCrack()
for data in data_values:
    for j in range(4):
        rc_forward.submit((data >> (32 * j)) & 0xffffffff)

data_next_1 = rc_forward.predict_getrandbits(128)
data_next_2 = rc_forward.predict_getrandbits(128)
print("Predicted the next two values")

state = lcg_state
message_offset = 0
for _ in range(SAMPLES):
    state = (lcg_a * state + lcg_c) % LCG_MOD
    message_offset += state

delta = (lcg_a * state + lcg_c) % LCG_MOD

print("Requesting ciphertext using predicted OTP")
get_round(io) 
io.sendline(str(data_next_1).encode())
response1 = io.recvline()
c1 = parse_int(rb"ciphertext:\s*(\d+)", response1)

get_round(io)
io.sendline(str(data_next_2).encode())
response2 = io.recvline()
c2 = parse_int(rb"ciphertext:\s*(\d+)", response2)

print("Running Franklin-Reiter")
message = franklin_reiter(n, E, c1, c2, delta)
print(f"Recovered plaintext integer: {message}")

flag_int = message - mask - message_offset
if flag_int < 0:
    raise RuntimeError("Recovered negative flag integer.")

flag = long_to_bytes(int(flag_int))
print(f"flag: {flag.decode()}")

io.interactive()
