#pragma once
#include <array>
#include <cstdint>
#include <optional>
#include <utility>
#include <vector>

#include "bytes.hpp"

enum {
    ENT_MAX_GRANTS = 8,
    ENT_CANON_MAX = 256
};

struct Ent {
    std::uint32_t product;
    std::uint32_t edition;
    std::uint32_t revision;
    std::array<std::uint32_t, ENT_MAX_GRANTS> grants;
    int ngrants;

    Ent()
        : product{}
        , edition{}
        , revision{}
        , grants{}
        , ngrants{}
    { }
};

struct Entitlement {
    Ent ent;
    std::vector<std::uint8_t> canon;

    Entitlement()
        : ent{}
        , canon{}
    { }
    Entitlement(Ent ent, std::vector<std::uint8_t> canon)
        : ent{ std::move(ent) }
        , canon{ std::move(canon) }
    { }
};

[[nodiscard]] std::optional<Digest> ent_mac_key(Bytes pak, Bytes lic);

[[nodiscard]] std::optional<Entitlement> ent_verify(Bytes lic, const Digest& key);

[[nodiscard]] std::uint32_t ent_grant_mask(const Ent& e);

[[nodiscard]] Digest ent_dlc_key(const Digest& key, Bytes canon);
[[nodiscard]] Digest ent_dlc_key_alt(const Digest& key, Bytes canon);
