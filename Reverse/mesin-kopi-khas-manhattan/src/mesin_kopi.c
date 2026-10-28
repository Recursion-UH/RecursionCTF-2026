#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define N1 16
#define N2 11
#define NF 105

static const uint8_t T_M[N1] = {
    229, 173, 135, 145, 25, 52, 216, 137, 81, 144, 253, 67, 6, 111, 122, 208
};
static const uint8_t E_M[N2] = {
    64, 169, 150, 223, 16, 140, 95, 103, 47, 136, 66
};
static const uint8_t F_C[NF] = {
    192, 34, 48, 141, 159, 43, 164, 88, 177, 173, 115, 66, 60, 34, 146, 208,
    239, 215, 16, 206, 100, 18, 42, 166, 80, 255, 120, 188, 89, 35, 197, 161,
    153, 252, 82, 217, 154, 215, 21, 100, 209, 166, 109, 248, 58, 179, 250, 117,
    83, 101, 179, 50, 124, 87, 210, 192, 231, 155, 136, 194, 155, 197, 254, 158,
    58, 46, 56, 255, 211, 242, 180, 143, 41, 159, 183, 62, 238, 76, 171, 87,
    200, 107, 223, 142, 31, 172, 30, 196, 109, 126, 10, 35, 132, 192, 236, 70,
    177, 182, 254, 153, 64, 36, 12, 64, 66
};

static uint8_t rol8(uint8_t v, int n) {
    return (uint8_t)((v << n) | (v >> (8 - n)));
}

static void unmask(uint8_t *t, uint8_t *e) {
    volatile uint32_t seed = 0xC0FFEE11u;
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

    uint8_t s = 0x5A;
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
