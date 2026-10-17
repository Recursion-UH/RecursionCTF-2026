# Writeup

### 1. Hastad's Broadcast Attack
We know that the public exponent is always `e = 3`, and we can query the server multiple times to obtain different moduli and ciphertexts.

Because `m**3 > n` for a single modulus, we cannot directly recover the plaintext by taking the cube root of the ciphertext. Instead, we can use Hastad's Broadcast Attack by collecting three pairs of moduli and ciphertexts.

The Chinese Remainder Theorem (CRT) combines the ciphertexts into a single integer (x) satisfying:

$$
x \equiv c_i \pmod{n_i}
$$

Since the plaintext remains the same across all three executions, CRT allows us to recover `x = m**3`, provided that the moduli are pairwise coprime and `m**3 < n1*n2*n3`.

### 2. Recovering the Plaintext
Once `m**3` is recovered, we use binary search to calculate the integer cube root:
```python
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
```

After computing the root, verify that it is exact:
```python
m = integer_cube_root(x)

assert m ** 3 == x, "Cube root is not exact"
```

Finally, we convert the recovered integer back into bytes to obtain the original plaintext and extract the flag.