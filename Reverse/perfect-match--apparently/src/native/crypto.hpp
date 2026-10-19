#pragma once
#include <cstddef>
#include <cstdint>

#include "bytes.hpp"

[[nodiscard]] Digest sha256(Bytes data);
[[nodiscard]] Digest hmac_sha256(Bytes key, Bytes msg);
void chacha20_xor(Bytes key, Bytes nonce, MutBytes data);
[[nodiscard]] bool crypto_equal(Bytes a, Bytes b);
