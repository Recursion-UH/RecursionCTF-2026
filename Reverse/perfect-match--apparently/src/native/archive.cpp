#include "archive.hpp"

#include <algorithm>
#include <cstring>
#include <optional>
#include <string>
#include <utility>

#include "bytes.hpp"
#include "crypto.hpp"
#include "obf.hpp"

namespace {
constexpr std::size_t SECTOR{ 2048 };
constexpr int MAX_ASSETS{ 16 };
constexpr int MAX_ENTRIES{ 8 };
constexpr std::size_t MAX_ASSET_BYTES{ 1u << 20 };
constexpr std::uint8_t OP_END{ 0 };
constexpr std::uint8_t OP_COPY{ 1 };
constexpr std::uint8_t OP_LITERAL{ 2 };
constexpr std::size_t ENTRY_HEADER_LEN{ 58 };

struct ProgEntry {
    std::uint32_t id;
    std::uint32_t rev;
    std::string label;
    Bytes ops;
    Digest digest;

    ProgEntry()
        : id{}
        , rev{}
        , label{}
        , ops{}
        , digest{}
    { }
};

struct Slot {
    std::uint32_t id;
    std::uint32_t rev;
    std::vector<std::uint8_t> data;

    Slot() : id{}, rev{}, data{} {}
    Slot(std::uint32_t id, std::uint32_t rev, std::vector<std::uint8_t> data)
        : id{ id }
        , rev{ rev }
        , data{ std::move(data) }
    { }
};

std::optional<std::size_t> scan_ops(Bytes p)
{
    std::size_t i{};

    while (i < p.size()) {
        std::uint8_t op{ p[i] };

        if (op == OP_END) {
            return i + 1;
        }

        if (op == OP_COPY) {
            if (i + 17 > p.size()) {
                return std::nullopt;
            }

            i += 17;
        } else if (op == OP_LITERAL) {
            if (i + 3 > p.size()) {
                return std::nullopt;
            }

            i += 3 + rd16le(p.data() + i + 1);
        } else {
            return std::nullopt;
        }
    }

    return std::nullopt;
}

std::optional<std::vector<ProgEntry>> read_entries(Bytes patch)
{
    std::vector<ProgEntry> ents{};
    std::size_t p{ 6 };

    if (patch.size() < 6 || std::memcmp(patch.data(), OBF("DPM1"), 4) != 0) {
        return std::nullopt;
    }

    int nents{ rd16le(patch.data() + 4) };
    if (nents <= 0 || nents > MAX_ENTRIES) {
        return std::nullopt;
    }

    for (int i{}; i < nents; i++) {
        if (p + ENTRY_HEADER_LEN > patch.size()) {
            return std::nullopt;
        }

        ProgEntry en{};
        en.id = rd32le(patch.data() + p);
        en.rev = rd32le(patch.data() + p + 4);
        en.label.assign(reinterpret_cast<const char*>(patch.data() + p + 8), 16);
        en.label.resize(std::strlen(en.label.c_str()));
        std::memcpy(en.digest.data(), patch.data() + p + 26, en.digest.size());

        auto ops_len{ scan_ops(patch.subspan(p + ENTRY_HEADER_LEN)) };
        if (!ops_len) {
            return std::nullopt;
        }

        en.ops = patch.subspan(p + ENTRY_HEADER_LEN, *ops_len);
        ents.push_back(std::move(en));
        p += ENTRY_HEADER_LEN + *ops_len;
    }

    return ents;
}

std::vector<Slot> read_pak_slots(Bytes pak)
{
    std::vector<Slot> slots{};

    if (pak.size() < PAK_HEADER_LEN || std::memcmp(pak.data(), OBF("PAK4"), 4) != 0) {
        return slots;
    }

    std::uint32_t count{ rd32le(pak.data() + 8) };
    for (std::uint32_t i{}; i < count && slots.size() < static_cast<std::size_t>(MAX_ASSETS); i++) {
        std::size_t e{ PAK_HEADER_LEN + static_cast<std::size_t>(i) * PAK_ENTRY_LEN };
        if (e + PAK_ENTRY_LEN > pak.size()) {
            break;
        }

        std::uint32_t sector{ rd32le(pak.data() + e + 8) };
        std::uint32_t size{ rd32le(pak.data() + e + 12) };
        if (static_cast<std::size_t>(sector) * SECTOR + size > pak.size() || size > MAX_ASSET_BYTES) {
            break;
        }

        Slot s{};
        s.id = rd32le(pak.data() + e);
        s.rev = rd32le(pak.data() + e + 4);
        auto* at{ pak.data() + static_cast<std::size_t>(sector) * SECTOR };
        s.data.assign(at, at + size);
        slots.push_back(std::move(s));
    }

    return slots;
}

std::optional<std::size_t> slot_find(const std::vector<Slot>& slots, std::uint32_t id, std::uint32_t rev)
{
    for (std::size_t i{}; i < slots.size(); i++) {
        if (slots[i].id == id && slots[i].rev == rev) {
            return i;
        }
    }

    return std::nullopt;
}

enum class Apply { Skip, Ok, Fatal };

Apply apply_entry(
    const ProgEntry& en,
    const std::vector<Slot>& slots,
    std::vector<std::uint8_t>& out
) {
    std::size_t q{};

    out.clear();
    while (q < en.ops.size()) {
        std::uint8_t op{ en.ops[q] };

        if (op == OP_END) {
            break;
        } else if (op == OP_COPY) {
            std::uint32_t sid{ rd32le(en.ops.data() + q + 1) };
            std::uint32_t srev{ rd32le(en.ops.data() + q + 5) };
            std::uint32_t off{ rd32le(en.ops.data() + q + 9) };
            std::uint32_t len{ rd32le(en.ops.data() + q + 13) };
            auto k{ slot_find(slots, sid, srev) };

            if (!k || static_cast<std::size_t>(off) + len > slots[*k].data.size()) {
                return Apply::Skip;
            }

            const auto& d{ slots[*k].data };
            out.insert(out.end(), d.begin() + off, d.begin() + off + len);
            q += 17;
        } else if (op == OP_LITERAL) {
            std::uint32_t len{ rd16le(en.ops.data() + q + 1) };

            out.insert(out.end(), en.ops.begin() + q + 3, en.ops.begin() + q + 3 + len);
            q += 3 + len;
        } else {
            return Apply::Skip;
        }
    }

    Digest digest{ sha256(out) };
    if (!crypto_equal(digest, en.digest)) {
        return Apply::Fatal;
    }

    return Apply::Ok;
}
}

std::optional<Seal> pak_seal(Bytes pak)
{
    if (pak.size() < PAK_HEADER_LEN || std::memcmp(pak.data(), OBF("PAK4"), 4) != 0) {
        return std::nullopt;
    }

    if (!(rd32le(pak.data() + 4) & PAK_SEALED)) {
        return std::nullopt;
    }

    std::uint32_t count{ rd32le(pak.data() + 8) };
    if (count < 1 || PAK_HEADER_LEN + PAK_ENTRY_LEN > pak.size()) {
        return std::nullopt;
    }

    if (rd32le(pak.data() + PAK_HEADER_LEN) != PAK_SEAL_ID) {
        return std::nullopt;
    }

    std::uint32_t sector{ rd32le(pak.data() + PAK_HEADER_LEN + 8) };
    std::uint32_t size{ rd32le(pak.data() + PAK_HEADER_LEN + 12) };
    std::uint32_t off{ sector * static_cast<std::uint32_t>(SECTOR) };
    if (static_cast<std::size_t>(off) + size > pak.size() || size < 28) {
        return std::nullopt;
    }

    Seal s{};
    s.product = rd32le(pak.data() + off);
    s.revision = rd32le(pak.data() + off + 4);
    s.req_mask = rd32le(pak.data() + off + 8);
    s.edition = rd32le(pak.data() + off + 12);
    s.nonce = pak.subspan(off + 16, 12);
    s.ct = pak.subspan(off + 28, size - 28);
    return s;
}

std::optional<std::vector<std::uint8_t>> archive_resolve(
    Bytes patch,
    Bytes pak,
    std::string_view want_label
) {
    auto ents{ read_entries(patch) };
    if (!ents) {
        return std::nullopt;
    }

    std::vector<Slot> slots{ read_pak_slots(pak) };

    for (bool changed{ true }; changed;) {
        changed = false;
        for (const ProgEntry& en : *ents) {
            std::vector<std::uint8_t> data{};

            if (slot_find(slots, en.id, en.rev)) {
                continue;
            }

            Apply rc{ apply_entry(en, slots, data) };
            if (rc == Apply::Skip) {
                continue;
            }

            if (rc == Apply::Fatal || slots.size() >= static_cast<std::size_t>(MAX_ASSETS)) {
                return std::nullopt;
            }

            slots.push_back(Slot{en.id, en.rev, std::move(data)});
            changed = true;
        }
    }

    std::optional<std::vector<std::uint8_t>> result{};
    for (const ProgEntry& en : *ents) {
        if (en.label != want_label) {
            continue;
        }

        auto j{ slot_find(slots, en.id, en.rev) };
        if (j) {
            result = slots[*j].data;
        }
    }

    return result;
}
