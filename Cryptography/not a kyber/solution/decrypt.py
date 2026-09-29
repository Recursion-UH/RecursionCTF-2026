import ast
import sys

from dist.util import *

from .bruteforce import *

choice = int(input("solver method: "))

if choice == 1:
    hidden_recovered = brute_force_hidden(grid, target, modulus, fold)
elif choice == 2:
    hidden_recovered = numpy_bruteforce(grid, target, modulus, fold)
elif choice == 3:
    hidden_recovered = mitm_hidden(grid, target, modulus, fold)
elif choice == 4:
    hidden_recovered = numpy_mitm_hidden(grid, target, modulus, fold)
else:
    print("invalid choice")
    sys.exit(1)


if hidden_recovered is None:
    print("[-] No hidden vector found.")
    sys.exit(1)


with open('src/enc.txt', 'r') as f:
    lines = f.readlines()
    u = ast.literal_eval(lines[0].split('=', 1)[1].strip())
    v = ast.literal_eval(lines[1].split('=', 1)[1].strip())


# basic decrypt function that used on kyber encryption
def decrypt(v, hidden, u, fold, modulus):
    if not isinstance(u[0], list) or not isinstance(v[0], list):
        u_chunks = [u]
        v_chunks = [v]
    else:
        u_chunks = u
        v_chunks = v

    decrypted_bits = []

    for u_chunk, v_chunk in zip(u_chunks, v_chunks):
        hidden_dot_u = [0]

        for hi, ui in zip(hidden, u_chunk):
            prod = multiply(hi, ui)
            hidden_dot_u = add(hidden_dot_u, prod)

        mn = sub(v_chunk, hidden_dot_u)
        mn = polymod([mn], fold)[0]

        bits = [
            round(2 * (c % modulus) / modulus) % 2
            for c in mn
        ]

        decrypted_bits.extend(bits)

    return decrypted_bits


decrypted_bits = decrypt(v, hidden_recovered, u, fold, modulus)

# ==================================================================
# at this point we just need to reconstruct the binary back into its
# original string representation really
# ==================================================================


# Convert bits back to bytes
msg = bytes(
    int("".join(map(str, decrypted_bits[i:i+8])), 2)
    for i in range(0, len(decrypted_bits), 8)
)

print("Recovered Message:", msg.decode())
