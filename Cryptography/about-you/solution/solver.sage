from sage.all import *
from sage.rings.polynomial.multi_polynomial_sequence import PolynomialSequence
import itertools, ast, sys

LEAK_BITS = 280
LEAK_MODULUS = Integer(2) ** LEAK_BITS

def load_challenge(path):
    vals = {}
    wanted = {"N", "e", "l_dp", "l_dq", "ct"}
    with open(path, "r") as fh:
        for line in fh:
            line = line.strip()
            if not line or "=" not in line:
                continue
            name, value = line.split("=", 1)
            name = name.strip()
            if name not in wanted:
                continue
            try:
                vals[name] = Integer(ast.literal_eval(value.strip()))
            except Exception:
                vals[name] = Integer(value.strip())
    missing = wanted - set(vals)
    if missing:
        raise ValueError("Missing fields: " + ", ".join(sorted(missing)))
    return vals

if len(sys.argv) != 2:
    print("Usage: sage solver.sage ../dist/output.txt")
    sys.exit(1)

C = load_challenge(sys.argv[1])
N, e = C["N"], C["e"]
l_dp, l_dq, ct = C["l_dp"], C["l_dq"], C["ct"]

M = e * LEAK_MODULUS
A = e * (l_dp + l_dq) - e**2 * l_dp * l_dq - 1

R.<x,y> = PolynomialRing(Zmod(M), 2)
f = ((N - 1) * x * y
     - (e * l_dq - 1) * x
     - (e * l_dp - 1) * y
     + A)

print("polynomial degree:", f.total_degree())
print("root bounds:", (e, e))

def small_roots_defund(f, bounds, m=3, d=4):
    Rbase = f.base_ring()
    modulus = Rbase.cardinality()
    fZ = f.change_ring(ZZ)
    P = fZ.parent()

    G_list = []
    for i in range(m + 1):
        base = modulus**(m-i) * fZ**i
        for shifts in itertools.product(range(d), repeat=fZ.nvariables()):
            shifted = base * prod(v**s for v, s in zip(fZ.variables(), shifts))
            G_list.append(shifted)

    print("shift polynomials:", len(G_list))
    G = PolynomialSequence(G_list, P)
    B, monomials = G.coefficients_monomials(sparse=False)
    monomials = vector(monomials)
    print("lattice before scaling:", B.nrows(), "x", B.ncols())

    factors = [monomial(*bounds) for monomial in monomials]
    for j, factor in enumerate(factors):
        B.rescale_col(j, factor)

    print("running Step-1 LLL")
    B = B.dense_matrix().LLL()
    print("Step-1 LLL complete")

    B = B.change_ring(QQ)
    for j, factor in enumerate(factors):
        B.rescale_col(j, 1 / factor)

    H = PolynomialSequence([], P.change_ring(QQ))

    for idx, h in enumerate(filter(None, B * monomials), 1):
        H.append(h)
        try:
            I = H.ideal()
            dim = I.dimension()
        except Exception as exc:
            print("[!] ideal failure at", idx, repr(exc))
            H.pop()
            continue

        if dim == -1:
            H.pop()
            print("poly %d: incompatible -> dropped (H=%d)" % (idx, len(H)))
            continue

        print("poly %d: accepted (H=%d, dim=%s)" % (idx, len(H), str(dim)))
        if dim == 0:
            print("zero-dimensional ideal reached")
            try:
                values = I.variety(ring=ZZ)
            except Exception as exc:
                print("[!] variety failed:", repr(exc))
                return []
            roots = []
            for root in values:
                try:
                    roots.append(tuple(Rbase(root[v]) for v in fZ.variables()))
                except Exception:
                    pass
            return roots
    return []

def validate_kl(root):
    if len(root) != 2:
        return False
    try:
        k, l = Integer(root[0]), Integer(root[1])
    except Exception:
        return False
    if not (0 < k < e and 0 < l < e):
        return False
    value = ((N - 1) * k * l
             - (e * l_dq - 1) * k
             - (e * l_dp - 1) * l
             + A)
    return value % M == 0

print("STEP 1: recover k and l")

raw = small_roots_defund(f, (e, e), m=3, d=4)
print("raw roots:", raw)

kl_candidates = []
for root in raw:
    if validate_kl(root):
        pair = (Integer(root[0]), Integer(root[1]))
        if pair not in kl_candidates:
            kl_candidates.append(pair)

print("validated (k,l):", kl_candidates)
if not kl_candidates:
    print("Step 1 failed")
    sys.exit(1)

def approximate_divisor_solve(f, Xbound, k, N, m=20, t=10):
    F, S = [], []
    z = f.parent().gen()
    for j in range(m + 1):
        F.append(f**j * k**(m-j) * N**max(0, t-j))
        S.append(z**j)

    dim = len(F)
    print("Step-2 lattice size:", dim, "x", dim)
    MAT = Matrix(ZZ, dim, dim)

    for r in range(dim):
        coeffs = F[r](z * Xbound).coefficients(sparse=False)
        coeffs += [0] * (dim - len(coeffs))
        MAT[r] = vector(ZZ, coeffs[:dim])

    print("running Step-2 LLL")
    MAT = MAT.LLL()
    print("Step-2 LLL complete")

    ret = []
    for r in range(dim):
        poly = 0
        for j in range(dim):
            coeff = QQ(MAT[r, j]) / Integer(Xbound)**j
            if coeff.denominator() != 1:
                poly = None
                break
            poly += ZZ(coeff) * z**j
        if poly not in (None, 0):
            ret.append(poly)

    print("reconstructed Step-2 polynomials:", len(ret))
    roots = set()
    for idx, poly in enumerate(ret, 1):
        try:
            rr = poly.roots(ring=ZZ, multiplicities=False)
        except Exception:
            try:
                rr = poly.roots(multiplicities=False)
            except Exception:
                rr = []
        for r in rr:
            h = Integer(r)
            if 0 <= h < Xbound:
                roots.add(h)
        if idx == 1 or idx % 5 == 0 or idx == len(ret):
            print("root scan:", idx, "/", len(ret), "| candidates:", len(roots))
    return sorted(roots)

print("STEP 2: recover p")

H_BOUND = Integer(2)**(512 - LEAK_BITS)

for idx, (k, l) in enumerate(kl_candidates, 1):
    print("trying (k,l) candidate", idx, "/", len(kl_candidates))
    print("k =", k)
    print("l =", l)

    modulus = k * N
    coef = e * LEAK_MODULUS
    if gcd(coef, modulus) != 1:
        print("[!] e*2**i not invertible modulo k*N")
        continue

    a = Integer((e*l_dp + k - 1) * inverse_mod(coef, modulus)) % modulus
    print("Step-2 modulus bits:", modulus.nbits())

    R2.<z> = PolynomialRing(QQ)
    f2 = z + QQ(a)
    h_candidates = approximate_divisor_solve(f2, H_BOUND, k, N, m=20, t=10)
    print("h_dp candidates:", h_candidates)

    for h_dp in h_candidates:
        dp = LEAK_MODULUS*h_dp + l_dp
        value = e*dp - 1 + k
        if value % k:
            continue
        p = gcd(Integer(value), N)
        if not (1 < p < N) or N % p:
            continue
        q = N // p
        try:
            dp_check = Integer(e.inverse_mod(p-1))
            dq_check = Integer(e.inverse_mod(q-1))
        except Exception:
            continue
        if dp_check != dp:
            continue
        num = e*dq_check - 1
        if num % (q-1):
            continue
        ell_check = Integer(num // (q-1))
        if ell_check != l:
            continue

        phi = (p-1)*(q-1)
        d = Integer(e.inverse_mod(phi))
        m_plain = Integer(pow(ct, d, N))
        raw = m_plain.to_bytes(max(1, (m_plain.nbits()+7)//8), "big")

        print("Factorization Success")
        print("h_dp =", h_dp)
        print("p    =", p)
        print("q    =", q)
        print("dp   =", dp)
        print("dq   =", dq_check)
        try:
            print("flag =", raw.decode())
        except Exception:
            pass
        exit()

print("Step 2 failed")
