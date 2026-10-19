#pragma once
#include <cstddef>
#include <cstdint>

// Compile-time string obfuscation.
//
// OBF("literal") constant-initializes an Enc<> from the literal, so the
// plaintext is consumed while the compiler evaluates the constexpr constructor
// and never reaches the object file. Each expansion owns a small static buffer
// that is zero-initialized (so no C++ runtime guard is pulled in) and filled by
// the runtime decode. OBFC("literal") is the same but capitalizes the first
// letter for display. Both yield a const char* valid for the enclosing full
// expression.
namespace obf {
constexpr uint8_t key(std::size_t i)
{
    return static_cast<uint8_t>(0x5a ^ static_cast<uint8_t>(i * 0x1b));
}

template <std::size_t N>
struct Enc {
    uint8_t enc[N];

    constexpr Enc(const char (&s)[N]) : enc{}
    {
        for (std::size_t i{}; i < N; i++) {
            enc[i] = static_cast<uint8_t>(s[i]) ^ key(i);
        }
    }

    // noinline stops the compiler from constant-folding the decode back into a
    // plaintext blob in .rodata.
    __attribute__((noinline))
    void decode_into(char* out) const
    {
        for (std::size_t i{}; i < N; i++) {
            out[i] = static_cast<char>(enc[i] ^ key(i));
        }
    }
};
}

#define OBF(s)                                                     \
    ([]() -> const char* {                                         \
        static constexpr obf::Enc<sizeof(s)> e{ s };                \
        static char out[sizeof(s)]{};                              \
        e.decode_into(out);                                        \
        return out;                                                \
    }())

#define OBFC(s)                                                    \
    ([]() -> const char* {                                         \
        static constexpr obf::Enc<sizeof(s)> e{ s };                \
        static char out[sizeof(s)]{};                              \
        e.decode_into(out);                                        \
        if (sizeof(s) > 1 && out[0] >= 'a' && out[0] <= 'z') {     \
            out[0] = static_cast<char>(out[0] - ('a' - 'A'));      \
        }                                                          \
        return out;                                                \
    }())
