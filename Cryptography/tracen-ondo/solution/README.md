# Tracen Ondo: Solution

Flag: `RECURSION{me-cchakkuccha_me-cchakkuccha_yo--isayoisa_yo--isayoisa}`

## Overview

The attachment is `ondo.txt` (a long stream of syllables) and `gen.py` (the generator with the seed and the flag removed).

The flag goes through three layers, so the solver peels them off in reverse:

1. Flag XOR a keystream from a 64-bit LCG (only the top byte of each state is used).
2. The ciphertext bytes are written as bits, with `0 = do` and `1 = sun_no`.
3. That text is written as bits again, with `0 = u` and `1 = ma` or `nma`.

## Step 1: Strip the noise (`u` / `ma` / `nma`)

`ma` and `nma` both mean `1`, and `u` means `0`. Parsing is unambiguous without delimiters: match tokens left to right with the longest first (`nma`, then `ma`, then `u`). Group the bits into bytes (8 bits, MSB first).

The result is ASCII text made only of `do` and `sun_no`.

## Step 2: Decode again (`do` / `sun_no`)

`do = 0`, `sun_no = 1`. Group into bytes again. This gives the ciphertext `ct`, which is the flag XOR a keystream. It looks like random bytes.

## Step 3: Break the truncated LCG

From `gen.py`:

```
s_{i+1} = A * s_i + C   (mod 2^64)
ks_i    = s_i >> 56     (top 8 bits only)
ct_i    = flag_i XOR ks_i
```

The flag starts with `RECURSION{`, so the first 10 keystream bytes are known:

```
h_i = ct_i XOR "RECURSION{"[i]      for i = 1..10
```

Each `h_i` is the top 8 bits of the state `s_i`. Write `s_i = h_i * 2^56 + x_i`, where `x_i` is the unknown low part, `0 <= x_i < 2^56`.

Substituting into the recurrence gives, for `i = 1..9`:

```
x_{i+1} - A * x_i  ≡  (A * h_i - h_{i+1}) * 2^56 + C   (mod 2^64)
```

All `x_i` are small compared to the modulus, so this is a lattice problem:

- Let `L = { u in Z^10 : u_{i+1} ≡ A * u_i (mod 2^64) }`.
  A basis is the row `(1, A, A^2, ..., A^9) mod 2^64` plus `2^64 * e_j` for `j = 2..10`. The determinant is `2^(64*9) = 2^576`.
- Compute a particular solution `p` of the congruences with `p_1 = 0`. Then `x - p` lies in `L`.
- The vector `x` is short: each of its 10 entries is below `2^56`, so the product of the bounds is `2^560`, which is below the determinant `2^576`. That makes the solution unique, and it is much closer to the lattice than a random target would be.
- Run LLL on the basis, then Babai's nearest plane algorithm with target `2^55 - p` (centering the unknowns around zero helps).

This recovers `x_1`, hence the full state `s_1 = h_1 * 2^56 + x_1`. Run the LCG forward to regenerate the whole keystream, XOR with `ct`, and read the flag.

## Reliability

With 10 known bytes (the length of `RECURSION{`), the attack succeeded on 200 out of 200 random seeds. With 9 bytes it worked 197 out of 200 times, and with 8 bytes only 80 out of 200. So the known prefix gives a comfortable margin, not a lucky one.

## Running the solver

```
pip install -U sympy      # needs 1.12 or newer for DomainMatrix.lll()
python solution/solver.py
```

The solver reads `dist/ondo.txt` relative to its own location, so it works from any directory. It prints the recovered state and the flag.

## Notes for organizers

- Only `dist/` is given to players: `gen.py` (public copy with a fake flag and a random seed) and `ondo.txt`.
- `src/real_gen.py` has the real flag and the fixed seed, and writes `dist/ondo.txt`. Rerunning it changes `ondo.txt` because of the random `ma` / `nma` noise, which is harmless, but keep only one copy in the repo.
- Do not change the leaked bits or the known prefix without retesting. The attack needs roughly 64 bits of leakage in total, and `RECURSION{` gives 80, so shortening the known prefix or leaking fewer bits per output can make the challenge unsolvable.