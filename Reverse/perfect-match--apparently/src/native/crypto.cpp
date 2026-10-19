#include "crypto.hpp"

#include <sodium.h>

#include <stdexcept>

static_assert(Digest{}.size() == crypto_hash_sha256_BYTES);
static_assert(Digest{}.size() == crypto_auth_hmacsha256_BYTES);

Digest sha256(Bytes data)
{
    Digest out{};
    crypto_hash_sha256(out.data(), data.data(), data.size());
    return out;
}

Digest hmac_sha256(Bytes key, Bytes msg)
{
    Digest out{};
    crypto_auth_hmacsha256_state state{};
    crypto_auth_hmacsha256_init(&state, key.data(), key.size());
    crypto_auth_hmacsha256_update(&state, msg.data(), msg.size());
    crypto_auth_hmacsha256_final(&state, out.data());
    return out;
}

void chacha20_xor(Bytes key, Bytes nonce, MutBytes data)
{
    if (
        key.size() != crypto_stream_chacha20_ietf_KEYBYTES ||
        nonce.size() != crypto_stream_chacha20_ietf_NONCEBYTES
    ) {
        throw std::invalid_argument("ChaCha20 requires a 32-byte key and 12-byte nonce");
    }

    if (data.size() > crypto_stream_chacha20_ietf_MESSAGEBYTES_MAX) {
        throw std::length_error("ChaCha20 message exceeds the IETF counter limit");
    }

    if (data.empty()) {
        return;
    }

    // Counter zero and the IETF nonce layout match generate.py
    if (
        crypto_stream_chacha20_ietf_xor_ic(
            data.data(), data.data(), data.size(), nonce.data(), 0, key.data()
        ) != 0
    ) {
        throw std::runtime_error("ChaCha20 encryption failed");
    }
}

bool crypto_equal(Bytes a, Bytes b)
{
    return a.size() == b.size() && (
        a.empty() || sodium_memcmp(a.data(), b.data(), a.size()) == 0
    );
}
