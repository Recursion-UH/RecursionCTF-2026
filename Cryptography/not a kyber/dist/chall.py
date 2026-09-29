import numpy as np

try:  # AES-GCM envelope (see util.seal)
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad
except ImportError:
    pass

from util import *

# per-message framing tag: hides payload length / structure
TAG = bytes.fromhex("000000000000000000000404523c095c1b18550641000e5812382c02550946073350311336451c000a5b44162c00")

# :3
def frame(data):
    assert len(data) <= len(TAG)
    return bytes(b ^ TAG[i] for i, b in enumerate(data))

def generate(modulus, fold):
    global degree, rank

    random_poly_size = 2 * degree
    matrix_raw = [[np.random.randint(0, modulus, size=random_poly_size).tolist() for _ in range(rank)] for _ in range(rank)]
    matrix = []
    for i in range(rank):
        row = []
        for j in range(rank):
            reduced_poly = polymod([matrix_raw[i][j]], fold)[0]
            row.append(reduced_poly)
        matrix.append(row)

    hidden_raw = [np.random.randint(0, 2, size=random_poly_size).tolist() for _ in range(rank)]
    e_raw = [np.random.randint(0, 2, size=random_poly_size).tolist() for _ in range(rank)]

    hidden = polymod(hidden_raw, fold)
    e = polymod(e_raw, fold)

    tag  = []
    for i in range(rank):
        row_sum = [0] * (2 * degree)
        for j in range(rank):
            row_sum = add(row_sum, multiply(matrix[i][j], hidden[j]))
        tag.append(mod(add(row_sum, e[i]), modulus))
    tag = polymod(tag, fold)

    with open("key.txt", "w", encoding="utf-8") as file:
        file.write(f"A = {matrix}\n")
        file.write(f"t = {tag}")

    with open("privkey.txt", "w", encoding="utf-8") as file:
        file.write(f"s = {hidden}")

    print("Data generated, check your ./key.txt and ./privkey.txt")
    return (matrix, tag, hidden)


def pre_encrypt(msg = ""):
    if msg == "":
        msg = input("[ENC] Enter secret message: ")

    plaintext = msg if isinstance(msg, bytes) else msg.encode()

    binary_msg = []
    for byte in plaintext:
        binary_msg.extend(int(bit) for bit in f"{byte:08b}")

    binary_msg = [x * ((modulus + 1) // 2) for x in binary_msg]
    return binary_msg

def encryption(grid, target, width, fold, msg):
    global degree

    chunks = [
        msg[i:i+degree]
        for i in range(0, len(msg), degree)
    ]

    all_u = []
    all_v = []

    for chunk in chunks:
        if len(chunk) < degree:
            chunk = chunk + [0] * (degree - len(chunk))

        r = np.random.randint(0, 2, size=degree).tolist()
        e1 = np.random.randint(0, 2, size=degree).tolist()
        e2 = np.random.randint(0, 2, size=degree).tolist()

        grid_transpose = [[grid[j][i] for j in range(width)] for i in range(width)]

        res = []

        for i in range(width):
            row_sum = [0]

            for j in range(width):
                prod = multiply(grid_transpose[i][j], r[j])
                row_sum = add(row_sum, prod)

            row_sum = add(row_sum, e1[i])
            res.append(row_sum)

        u = [mod(poly, modulus) for poly in polymod(res, fold)]

        target_dot_r = [0]

        for target_i, ri in zip(target, r):
            prod = multiply(target_i, ri)
            target_dot_r = add(target_dot_r, prod)

        res = add(target_dot_r, e2)
        res = add(res, chunk)

        v = mod(polymod([res], fold)[0], modulus)

        all_u.append(u)
        all_v.append(v)

        with open("enc.txt", "w", encoding="utf-8") as file:
            file.write(f"u = {all_u}\n")
            file.write(f"v = {all_v}")

    print("Encryption complete, check your ./enc.txt")
    return (all_u, all_v)

if __name__ == "__main__":
    matrix, tag, hidden = generate(
        modulus = modulus,
        fold = fold
    )
    u, v = encryption(
        grid = matrix,
        target = tag,
        width = rank,
        fold = fold,
        msg = pre_encrypt("")
    )