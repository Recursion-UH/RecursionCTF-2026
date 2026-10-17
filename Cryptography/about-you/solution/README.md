# Writeup

### 1. Recovering `k` and `l`

From the challenge, the leaked values are the 280 least significant bits of `dp` and `dq`. Let

$$
T=2^{280},\qquad L_p=l\_dp,\qquad L_q=l\_dq.
$$


We can write the CRT exponents as

$$
d_p=Th_p+L_p,\qquad d_q=Th_q+L_q,
$$

where `h_p` and `h_q` are the unknown high bits.

The challenge defines `k` and `l` through

$$
ed_p=k(p-1)+1,\qquad ed_q=l(q-1)+1.
$$

Rearranging gives

$$
kp=ed_p+k-1 \implies eTh_p+eL_p+k-1,
$$

$$
lq=ed_q+l-1 \implies eTh_q+eL_q+l-1.
$$

Set

$$
M=eT=e2^{280}.
$$

Because `e*T*h_p` and `e*T*h_q` are multiples of `M`, reducing the equations modulo `M` removes the unknown high bits:

$$
kp\equiv eL_p+k-1\pmod M,
$$

$$
lq\equiv eL_q+l-1\pmod M.
$$

Multiplying these congruences and using `p*q=N` gives

$$
klN\equiv(eL_p+k-1)(eL_q+l-1)\pmod M.
$$

Expanding and moving all terms to the left:

$$
\begin{aligned}
0\equiv{}&(N-1)kl\\
&-(eL_q-1)k\\
&-(eL_p-1)l\\
&+e(L_p+L_q)-e^2L_pL_q-1
\pmod M.
\end{aligned}
$$

Define `M` and `A` as follows:

```python
M = e * TWO_I
A = e * (l_dp + l_dq) - e**2 * l_dp * l_dq - 1
```

`M` is the modulus used to eliminate the unknown high-bit terms. `A` is the constant term left after expanding and collecting the equation.

Then the congruence as a polynomial can be represented by:

```python
R.<x,y> = PolynomialRing(Zmod(M), 2)
f = (
    (N - 1) * x * y
    - (e * l_dq - 1) * x
    - (e * l_dp - 1) * y
    + A
)
```

Here, `x` and `y` represent candidate values for `k` and `l`. The actual values should satisfy

$$
f(k,l)\equiv0\pmod M,
\qquad 0<k<e,\quad 0<l<e.
$$

The function `small_roots_defund()` builds shifted polynomials, converts their coefficients into a lattice matrix, scales the columns according to the root bounds, and applies LLL. The reduced rows are converted back into polynomials, which are combined to search for roots. LLL does not directly return `k,l`, it provides shorter polynomial combinations that may expose the small roots. The candidates are then checked:

```python
if not (0 < k < e and 0 < l < e):
    return False

value = (
    (N - 1) * k * l
    - (e * l_dq - 1) * k
    - (e * l_dp - 1) * l
    + A
)
return value % M == 0
```

This filters candidates by their expected range and verifies the original modular equation.

### 2. Recovering the high bits of `dp`

Once a candidate `k` is found, the next step is to recover `h_p`, the unknown high part of `dp`. Since `p` is 512 bits and `d_p < p-1`, the upper bound for h_p is:

$$
0\le h_p<2^{512-280}=2^{232}.
$$

The corresponding code is:

```python
H_BOUND = Integer(2)**(512 - LEAK_BITS)
```

Start again from

$$
ed_p=k(p-1)+1
$$

and substitute `d_p=T*h_p+L_p`:

$$
eTh_p+eL_p=k(p-1)+1.
$$

Rearranging gives

$$
eTh_p+(eL_p+k-1)=kp.
$$

Let `B = e*L_p+k-1`. Then

$$
eTh_p+B=kp.
$$

Then, compute:

```python
modulus = k * N
coef = e * TWO_I

if gcd(coef, modulus) != 1:
    continue

a = Integer(
    (e*l_dp + k - 1) * inverse_mod(coef, modulus)
) % modulus
```

The GCD check ensures that `coef` has an inverse modulo `k*N`, so the call to `inverse_mod()` is defined. The value `a` is the modular product `B*(e*T)**-1` modulo `k*N`.

Reducing the equation `e*T*h_p+B=k*p` modulo `k` gives

$$
eTh_p+B\equiv0\pmod k.
$$

If `e*T` is invertible modulo `k`, then

$$
h_p\equiv-B(eT)^{-1}\pmod k.
$$

For the candidate-recovery step, define

$$
a=B(eT)^{-1}\pmod{kN}.
$$

This modular value is computed using modulus `k*N`. Reducing the resulting congruence modulo `k` gives the necessary relation

$$
h_p\equiv-a\pmod k.
$$

The lattice is constructed from shifted powers of `f2 = z + QQ(a)`, scaled using the bound `H_BOUND`. After LLL reduction, the resulting polynomials are examined for integer roots within the bound. Each root is treated as a candidate for `h_dp` and subsequently validated through factorization and CRT checks.

### 3. Factoring `N` and validating the candidate

For each candidate `h_dp`, reconstruct the full CRT exponent:

```python
dp = TWO_I * h_dp + l_dp
value = e * dp - 1 + k
p = gcd(Integer(value), N)
```

From the challenge relation,

$$
ed_p=k(p-1)+1,
$$

we obtain

$$
ed_p-1+k=kp.
$$

Therefore, `p` can be recovered as:

$$
p=\gcd(ed_p-1+k,N),
$$

provided `k` does not share a factor with `q`. The other factor is then calculated as:

```python
q = N // p
```

Candidates that do not produce a proper factor are rejected. The CRT exponents are then checked again:

```python
dp_check = Integer(e.inverse_mod(p-1))
dq_check = Integer(e.inverse_mod(q-1))

if dp_check != dp:
    continue
```

Finally, recompute the multiplier for `q` and verify that it matches the candidate `l`.

### 4. Decrypting the flag

After recovering and validating `p` and `q`, calculate Euler's totient and the private exponent, then decrypt the ciphertext:

```python
phi = (p-1)*(q-1)
d = Integer(e.inverse_mod(phi))
m_plain = Integer(pow(ct, d, N))
```

Finally, the integer is converted back to bytes and printed as the flag.
