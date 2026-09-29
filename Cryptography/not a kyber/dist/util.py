import numpy as np

rank = 2
degree = 12
modulus = 7981
fold = [1] + [0] * (degree-1) + [1] 

# Just Some Utility functions
def cbd(n, eta=2):
    """Centered binomial sample: n coefficients in [-eta, eta]."""
    return np.random.randint(0, 2, size=n).tolist()

def multiply(a, b):
    prod = [0] * (len(a) + len(b) - 1)
    for i, ca in enumerate(a):
        for j, cb in enumerate(b):
            prod[i + j] += ca * cb
    return prod

def add(a, b):
    res = [0] * max(len(a), len(b))
    for i in range(len(res)):
        ca = a[i] if i < len(a) else 0
        cb = b[i] if i < len(b) else 0
        res[i] = ca + cb
    return res

def sub(a, b):
    res = [0] * max(len(a), len(b))
    for i in range(len(res)):
        ca = a[i] if i < len(a) else 0
        cb = b[i] if i < len(b) else 0
        res[i] = ca - cb
    return res

def mod(poly, modulus):
    return [x % modulus for x in poly]

def polymod(poly_list, fold):
    degree_internal = len(fold) - 1
    reduced = []
    for a in poly_list:
        res = [0] * degree_internal
        for i, coeff in enumerate(a):
            quotient = i // degree_internal
            remainder = i % degree_internal
            if quotient % 2 == 0:
                res[remainder] += coeff
            else:
                res[remainder] -= coeff
        reduced.append(res)
    return reduced
