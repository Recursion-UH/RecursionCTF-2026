#!/usr/bin/env python3
"""Generate mesin_kopi.c (v2) from the CONFIG block below.
Usage: python3 gen.py   ->   writes mesin_kopi.c
"""

# ---------------- CONFIG ----------------
S1   = b"ristretto_lungo!"   # stage 1 "takaran": exactly 16 chars
S2   = b"astonmachan"        # stage 2 "racikan": 1..31 chars
FLAG = b"RECURSION{Sepatah_Dua_Kata_Dari_Cafe_Lagi...._https://youtube.com/shorts/DSwjbYK0JD4?si=BtlDkvJ16EI6FNec}"
# ----------------------------------------

assert len(S1) == 16 and 0 < len(S2) <= 31
assert FLAG.startswith(b"RECURSION{") and FLAG.endswith(b"}")

M32 = 0xFFFFFFFF
MASK_SEED = 0xC0FFEE11
S_SEED = 0x5A

def rol8(v, n): return ((v << n) | (v >> (8 - n))) & 0xFF

# stage 1 targets: chained rolling state
t, s = [], S_SEED
for i, c in enumerate(S1):
    s = (rol8(s ^ c, 3) + (i * 7 + 1)) & 0xFF
    t.append(s)

# stage 2 targets: depend on stage 1 input
e = [(c ^ S1[j % 16] ^ ((j * 3) & 0xFF)) for j, c in enumerate(S2)]

# runtime unmasking stream (LCG) for both tables
y = MASK_SEED
def mask():
    global y
    y = (y * 1103515245 + 12345) & M32
    return (y >> 16) & 0xFF
t_m = [v ^ mask() for v in t]
e_m = [v ^ mask() for v in e]

# stage 3: key stream seeded by FNV-1a(S2 || S1)
h = 2166136261
for c in S2 + S1:
    h = ((h ^ c) * 16777619) & M32
x, f_c = h, []
for c in FLAG:
    x = (x * 1664525 + 1013904223) & M32
    f_c.append(c ^ (x >> 24))

def arr(a):
    rows = [", ".join(str(v) for v in a[i:i + 16]) for i in range(0, len(a), 16)]
    return "{\n    " + ",\n    ".join(rows) + "\n}"

TEMPLATE = r'''#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define N1 16
#define N2 @N2@
#define NF @NF@

static const uint8_t T_M[N1] = @T@;
static const uint8_t E_M[N2] = @E@;
static const uint8_t F_C[NF] = @F@;

static uint8_t rol8(uint8_t v, int n) {
    return (uint8_t)((v << n) | (v >> (8 - n)));
}

static void unmask(uint8_t *t, uint8_t *e) {
    volatile uint32_t seed = 0x@MS@u;
    uint32_t y = seed;
    for (int i = 0; i < N1; i++) { y = y * 1103515245u + 12345u; t[i] = T_M[i] ^ (uint8_t)(y >> 16); }
    for (int j = 0; j < N2; j++) { y = y * 1103515245u + 12345u; e[j] = E_M[j] ^ (uint8_t)(y >> 16); }
}

static void brew_coffee(const char *input) {
    uint8_t t[N1], e[N2];
    unmask(t, e);

    if (strlen(input) != N1) {
        printf("Error: Takaran air tidak presisi. Mesin menolak menyeduh.\n");
        return;
    }

    uint8_t s = 0x@SS@;
    int ok = 1;
    for (int i = 0; i < N1; i++) {
        s = (uint8_t)(rol8((uint8_t)(s ^ (uint8_t)input[i]), 3) + (uint8_t)(i * 7 + 1));
        if (s != t[i]) ok = 0;
    }
    if (!ok) {
        printf("Error: Rasanya terlalu pahit. Mesin membuang kopinya.\n");
        return;
    }

    printf("\nResep diterima. Mesin mulai memanaskan air...\n");
    printf("Sembari air sedang dimasak\n");
    printf("Apakah kamu mengetahui sebuah racikan yang tidak boleh dilupakan? : ");

    char author[32];
    if (scanf("%31s", author) != 1) return;

    int ok2 = 1;
    if (strlen(author) != N2) {
        ok2 = 0;
    } else {
        for (int j = 0; j < N2; j++) {
            if (((uint8_t)author[j] ^ (uint8_t)input[j % N1] ^ (uint8_t)(j * 3)) != e[j]) ok2 = 0;
        }
    }
    if (!ok2) {
        printf("\nError: Entitas tidak dikenali. Mesin berhenti memanaskan air.\n");
        return;
    }

    uint32_t h = 2166136261u;
    for (int j = 0; j < N2; j++) { h ^= (uint8_t)author[j]; h *= 16777619u; }
    for (int i = 0; i < N1; i++) { h ^= (uint8_t)input[i];  h *= 16777619u; }

    printf("\nOtorisasi berhasil! Aroma kopi menyeruak, secangkir espresso tersaji.\n");
    printf("Ada secarik kertas menempel di bawah cangkir:\n\n> ");
    uint32_t x = h;
    for (int i = 0; i < NF; i++) {
        x = x * 1664525u + 1013904223u;
        putchar(F_C[i] ^ (uint8_t)(x >> 24));
    }
    printf("\n\n");
}

int main(void) {
    char input[32];
    printf("=== Mesin Kopi Khas dari Manhattan (Re:Wired) ===\n");
    printf("Masukkan resep rahasia (16 karakter): ");
    if (scanf("%31s", input) != 1) return 1;
    brew_coffee(input);
    return 0;
}
'''

out = (TEMPLATE.replace("@N2@", str(len(S2))).replace("@NF@", str(len(FLAG)))
       .replace("@T@", arr(t_m)).replace("@E@", arr(e_m)).replace("@F@", arr(f_c))
       .replace("@MS@", f"{MASK_SEED:08X}").replace("@SS@", f"{S_SEED:02X}"))
open("mesin_kopi.c", "w").write(out)
print("wrote mesin_kopi.c")
