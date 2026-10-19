#pragma once
#include <cstdint>
#include <optional>
#include <string_view>
#include <vector>

#include "bytes.hpp"

enum {
    PAK_HEADER_LEN = 12,
    PAK_ENTRY_LEN = 32,
    PAK_SEALED = 1u,
    PAK_SEAL_ID = 0x31u
};

struct Seal {
    std::uint32_t product;
    std::uint32_t revision;
    std::uint32_t req_mask;
    std::uint32_t edition;
    Bytes nonce;
    Bytes ct;

    Seal()
        : product{}
        , revision{}
        , req_mask{}
        , edition{}
        , nonce{}
        , ct{}
    { }
};

[[nodiscard]] std::optional<Seal> pak_seal(Bytes pak);

[[nodiscard]] std::optional<std::vector<std::uint8_t>> archive_resolve(
    Bytes patch,
    Bytes pak,
    std::string_view want_label
);
