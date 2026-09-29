import ast
import itertools
import time

import numpy as np

from dist.util import *

# Load the settings
with open('dist/key.txt', 'r') as f:
    lines = f.readlines()
    grid = ast.literal_eval(lines[0].split('=', 1)[1].strip())
    target = ast.literal_eval(lines[1].split('=', 1)[1].strip())


def brute_force_hidden(grid, target, modulus, fold):
    # Due to hidden_raw generating {0, 1} for size 2*degree and reducing by x^degree + 1,
    # the coefficients of the resulting polynomial are in {-1, 0, 1}
    possibilities = [-1, 0, 1]

    # Generate all possible polynomials of degree degree-1 (3^degree possibilities)
    degree_len = len(target[0])
    polys = list(itertools.product(possibilities, repeat=degree_len))

    # Precompute grid[0][0] * h0 and grid[0][1] * h1 to speed up the loop
    print("Precomputing polynomial multiplications...")
    grid00_h0 = {p: polymod([multiply(grid[0][0], p)], fold)[0] for p in polys}
    grid01_h1 = {p: polymod([multiply(grid[0][1], p)], fold)[0] for p in polys}

    valid_e = {0, 1, modulus-1}

    print(f"Checking {len(polys)**2} combinations...")
    start_time = time.time()
    for h0 in polys:
        p0 = grid00_h0[h0]
        for h1 in polys:
            p1 = grid01_h1[h1]

            # e0 = target0 - (grid00*h0 + grid01*h1)
            sum0 = add(p0, p1)
            e0 = sub(target[0], sum0)
            e0 = mod(e0, modulus)

            # Check if all coefficients of e0 are valid
            if all(c in valid_e for c in e0):
                # Verify second row (target1)
                res10 = polymod([multiply(grid[1][0], h0)], fold)[0]
                res11 = polymod([multiply(grid[1][1], h1)], fold)[0]
                sum1 = add(res10, res11)
                e1 = sub(target[1], sum1)
                e1 = mod(e1, modulus)

                if all(c in valid_e for c in e1):
                    print("\n[+] Hidden vector found!")
                    end_time = time.time()
                    print(f"Time taken: {end_time - start_time:.2f} seconds")
                    print(f"hidden[0] = {list(h0)}")
                    print(f"hidden[1] = {list(h1)}")

                    return [list(h0), list(h1)]

    print("[-] Not found.")
    return None


def _all_polys(degree):
    idx = np.unravel_index(np.arange(3 ** degree), (3,) * degree)
    return (np.stack(idx, axis=1) - 1).astype(np.int8)


def build_matrix(a, degree):
    # Matrix M such that polymod(conv(a, p), X^degree + 1) == M @ p
    T = np.zeros((degree, 2 * degree - 1), dtype=np.int64)
    for shift in range(2 * degree - 1):
        for i in range(degree):
            j = shift - i
            if 0 <= j < degree:
                T[i, shift] = a[j]
    R = np.zeros((degree, 2 * degree - 1), dtype=np.int64)
    for j in range(degree):
        for shift in range(2 * degree - 1):
            if shift % degree == j:
                R[j, shift] = 1 if (shift // degree) % 2 == 0 else -1
    return R @ T.T


def numpy_bruteforce(grid, target, modulus, fold):
    # Same search space as brute_force_hidden (all 3^(2*degree) pairs) but with numpy
    # polynomial arithmetic instead of python loops.
    start = time.time()
    degree = len(target[0])
    P = _all_polys(degree)
    target0 = np.asarray(target[0], dtype=np.int64)
    target1 = np.asarray(target[1], dtype=np.int64)
    valid_e = np.asarray([0, 1, modulus - 1], dtype=np.int64)

    # pc = [grid[0][0]*h, grid[0][1]*h, grid[1][0]*h, grid[1][1]*h] for every h, reduced mod X^degree + 1
    pc = [P @ build_matrix(grid[i][j], degree).T for i in range(2) for j in range(2)]
    precompute_time = time.time()

    print(f"Checking {P.shape[0]**2} combinations...")
    for i0 in range(P.shape[0]):
        e0 = (target0 - pc[0][i0] - pc[1]) % modulus
        mask0 = np.isin(e0, valid_e).all(axis=1)
        cand = np.nonzero(mask0)[0]
        if cand.size == 0:
            continue

        e1 = (target1 - pc[2][i0] - pc[3][cand]) % modulus
        mask1 = np.isin(e1, valid_e).all(axis=1)
        hits = cand[np.nonzero(mask1)[0]]
        if hits.size > 0:
            i1 = int(hits[0])
            end = time.time()
            print("\n[+] Hidden vector found!")
            print(f"Precompute: {precompute_time - start:.2f}s | Search: {end - precompute_time:.2f}s | Total: {end - start:.2f}s")
            print(f"hidden[0] = {P[i0].tolist()}")
            print(f"hidden[1] = {P[i1].tolist()}")
            return [P[i0].tolist(), P[i1].tolist()]

    print("[-] Not found.")
    return None


def mitm_hidden(grid, target, modulus, fold, slots=6):
    degree_len = len(target[0])
    slots = min(slots, degree_len)
    possibilities = [-1, 0, 1]
    polys = list(itertools.product(possibilities, repeat=degree_len))
    slot_idx = list(range(slots))
    err_patterns = list(itertools.product(possibilities, repeat=slots))
    valid_e = {0, 1, modulus - 1}

    print(f"Building MITM table over {len(polys)} h0 candidates "
          f"(keyed on {slots}/{degree_len} coefficients)...")
    start_time = time.time()

    table = {}
    for h0 in polys:
        p0 = polymod([multiply(grid[0][0], h0)], fold)[0]
        p0 = mod(p0, modulus)
        key = tuple(p0[i] for i in slot_idx)
        table.setdefault(key, []).append((h0, p0))

    build_time = time.time()
    print(f"Table built in {build_time - start_time:.2f}s "
          f"({len(table)} distinct keys). Probing {len(polys)} h1 candidates "
          f"x {len(err_patterns)} error patterns...")

    for h1 in polys:
        p1 = polymod([multiply(grid[0][1], h1)], fold)[0]
        p1 = mod(p1, modulus)
        base = mod(sub(target[0], p1), modulus)
        base_key_vals = [base[i] for i in slot_idx]

        for err in err_patterns:
            probe_key = tuple((base_key_vals[i] - err[i]) % modulus for i in range(slots))
            bucket = table.get(probe_key)
            if not bucket:
                continue

            for h0, p0 in bucket:
                e0 = mod(sub(base, p0), modulus)
                if not all(c in valid_e for c in e0):
                    continue  # false positive from the partial key

                res10 = polymod([multiply(grid[1][0], h0)], fold)[0]
                res11 = polymod([multiply(grid[1][1], h1)], fold)[0]
                e1 = mod(sub(target[1], add(res10, res11)), modulus)

                if all(c in valid_e for c in e1):
                    end_time = time.time()
                    print("\n[+] Hidden vector found!")
                    print(f"Time taken: {end_time - start_time:.2f} seconds")
                    print(f"hidden[0] = {list(h0)}")
                    print(f"hidden[1] = {list(h1)}")
                    return [list(h0), list(h1)]

    print("[-] Not found.")
    return None


def numpy_mitm_hidden(grid, target, modulus, fold, slots=6):
    """Numpy-accelerated version of mitm_hidden: same idea, matrix-multiply
    instead of multiply()/polymod() calls in a python loop."""
    start = time.time()
    degree = len(target[0])
    slots = min(slots, degree)

    P = _all_polys(degree)
    target0 = np.asarray(target[0], dtype=np.int64)
    target1 = np.asarray(target[1], dtype=np.int64)

    pc00 = (P @ build_matrix(grid[0][0], degree).T) % modulus   # grid00*h0 for every h0
    pc01 = (P @ build_matrix(grid[0][1], degree).T) % modulus   # grid01*h1 for every h1
    pc10 = (P @ build_matrix(grid[1][0], degree).T) % modulus   # grid10*h0 for every h0
    pc11 = (P @ build_matrix(grid[1][1], degree).T) % modulus   # grid11*h1 for every h1

    precompute_time = time.time()

    slot_idx = np.arange(slots)
    keys00 = pc00[:, slot_idx]
    table = {}
    for i in range(P.shape[0]):
        table.setdefault(tuple(keys00[i].tolist()), []).append(i)

    build_time = time.time()
    print(f"Precompute: {precompute_time - start:.2f}s | "
          f"Table build: {build_time - precompute_time:.2f}s "
          f"({len(table)} distinct keys)")

    err_idx = np.unravel_index(np.arange(3 ** slots), (3,) * slots)
    err_patterns = np.stack(err_idx, axis=1) - 1 if slots > 0 else np.zeros((1, 0), dtype=np.int8)
    valid_e = np.asarray([0, 1, modulus - 1], dtype=np.int64)
    base_all = (target0[None, :] - pc01) % modulus

    print(f"Probing {P.shape[0]} h1 candidates x {err_patterns.shape[0]} error patterns...")

    for i1 in range(P.shape[0]):
        base = base_all[i1]
        probe_keys = (base[slot_idx][None, :] - err_patterns) % modulus

        for pk in probe_keys:
            bucket = table.get(tuple(pk.tolist()))
            if not bucket:
                continue
            for i0 in bucket:
                e0 = (base - pc00[i0]) % modulus
                if not np.isin(e0, valid_e).all():
                    continue
                e1 = (target1 - pc10[i0] - pc11[i1]) % modulus
                if np.isin(e1, valid_e).all():
                    end = time.time()
                    print("\n[+] Hidden vector found!")
                    print(f"Total: {end - start:.2f}s")
                    print(f"hidden[0] = {P[i0].tolist()}")
                    print(f"hidden[1] = {P[i1].tolist()}")
                    return [P[i0].tolist(), P[i1].tolist()]

    print("[-] Not found.")
    return None
