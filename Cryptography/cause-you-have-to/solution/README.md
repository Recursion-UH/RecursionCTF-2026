# Writeup

### 1. Recovering the MT19937 State

The server uses `random.Random` to generate 128-bit values. When a submitted guess is incorrect, the server reveals the actual value in the `Invalid Value` message. RandCrack requires 624 consecutive 32-bit outputs to reconstruct the MT19937 state. Since each `getrandbits(128)` call consumes four 32-bit outputs, we need:

$$
\text{SAMPLES} = \frac{624}{4} = 156
$$

Therefore, collecting 156 values provides the 624 outputs needed by `randcrack`.

```python
rc = RandCrack()

for value in data_values:
    for j in range(4):
        rc.submit((value >> (32 * j)) & 0xffffffff)
```

The secret values (`mask`, the initial LCG state, and the LCG parameters) are generated before the first observed value. We therefore use `randcrack.offset()` to rewind across the 156 observed values and the 44 32-bit outputs consumed during secret initialization.

```python
rc_back.offset(-(SAMPLES * 4))
rc_back.offset(-44)
```

The initialization offset is 44 words. `mask` consumes 32 words, `hehe_state` consumes 4 words, `haha` consumes 4 words, and `hihi` consumes another 4 words. Thus, the total is `32 + 4 + 4 + 4 = 44` words.

After rewinding, the solver predicts the earlier values and checks the alignment by predicting the first observed value again.

### 2. Recovering the RSA Modulus

For each revealed value `v_i`, the server provides a signature:

$$
c_i = v_i^e \bmod N
$$

Therefore, `N` divides $v_i^e-c_i$. We recover a candidate modulus by taking the greatest common divisor of these differences:

```python
n = 0
for value, signature in zip(data_values, signatures):
    n = gcd(n, pow(value, E) - signature)
```

Using multiple pairs usually yields the RSA modulus \(N\). 

### 3. Reconstructing the LCG and Obtaining Related Ciphertexts

The message starts as:

$$
M_0 = \text{FLAG} + \text{mask}
$$

After each round, the LCG state is updated as:

$$
s_{i+1} = (a s_i + c) \bmod 2^{128}
$$

and the message is increased by that state:

$$
M_{i+1} = M_i + s_{i+1}
$$

After the first 156 rounds, the message is:

$$
M_{156} = \text{FLAG} + \text{mask} + \sum_{i=1}^{156}s_i
$$

Using the recovered MT19937 state, we predict the next two values and submit them to obtain two ciphertexts from consecutive rounds.

The first ciphertext encrypts $M_{156}$. The second encrypts $M_{156}+\Delta$, where the known offset is the next LCG state:

$$
\Delta = s_{157}
$$

### 4. Franklin-Reiter Related-Message Attack

The two ciphertexts satisfy:

$$
C_1 = M^{37} \bmod N
$$

$$
C_2 = (M+\Delta)^{37} \bmod N
$$

We use the two ciphertexts and their known relationship to recover the original message `M` using the Franklin-Reiter attack.

$$
f_1(x) = x^{37}-C_1
$$

$$
f_2(x) = (x+\Delta)^{37}-C_2
$$

Because the plaintext relationship and $\Delta$ are known, the Franklin-Reiter attack computes the polynomial GCD to recover the first plaintext $M=M_{156}$.

The solver uses `fast_polynomial_gcd` for the polynomial GCD over the composite RSA modulus.

### 5. Recovering the Flag

Once $M_{156}$ is recovered, subtract the mask and the accumulated LCG states:

$$
\text{FLAG} = M_{156} - \text{mask} - \sum_{i=1}^{156}s_i
$$

Finally, the solver recovers the flag by subtracting the mask and the accumulated LCG states from the recovered message. It then converts the resulting integer into bytes and prints the flag.

```python
flag_int = message - mask - message_offset  
flag = long_to_bytes(int(flag_int))
print(flag.decode())
```