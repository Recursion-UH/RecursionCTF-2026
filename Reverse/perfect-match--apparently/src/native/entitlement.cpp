#include "entitlement.hpp"

#include <algorithm>
#include <array>
#include <cstdio>
#include <cstring>
#include <dlfcn.h>
#include <iterator>
#include <optional>

#include "bytes.hpp"
#include "crypto.hpp"
#include "obf.hpp"

namespace {
enum {
    LIC_VERSION = 2,
    LIC_HEADER_LEN = 7,
    TLV_LEN = 6,
    T_PRODUCT = 1,
    T_EDITION = 2,
    T_REVISION = 3,
    T_GRANT = 4
};

enum {
    PAK_SEED_OFF = 0x1a4,
    PAK_SEED_LEN = 8,
    PAK_ANCHOR_OFF = 0x1ac,
    PAK_ANCHOR_LEN = 32,
    ANCHOR_ROUNDS = 65536,
    LIC_TERM_LEN = 2,
    IMAGE_TAIL = 22,
    IMAGE_READ_MAX = 1 << 20
};

constexpr std::size_t ANCHOR_CTX_LEN{ sizeof("onyx/binding") - 1 };

#if defined(__GNUC__)
#define ATOM __attribute__((noinline))
#else
#define ATOM
#endif

void wr32le(std::uint8_t* p, std::uint32_t v)
{
    p[0] = static_cast<std::uint8_t>(v);
    p[1] = static_cast<std::uint8_t>(v >> 8);
    p[2] = static_cast<std::uint8_t>(v >> 16);
    p[3] = static_cast<std::uint8_t>(v >> 24);
}

std::optional<Digest> image_digest()
{
    static std::array<std::uint8_t, IMAGE_READ_MAX> buf{};
    Dl_info info{};
    std::size_t n{};

    if (!dladdr(reinterpret_cast<const void*>(&image_digest), &info) || !info.dli_fname) {
        return std::nullopt;
    }

    FILE* f{ std::fopen(info.dli_fname, OBF("rb")) };
    if (!f) {
        return std::nullopt;
    }

    n = std::fread(buf.data(), 1, buf.size(), f);
    if (n == buf.size() && std::fgetc(f) != EOF) {
        n = 0;
    }

    std::fclose(f);
    if (n == 0) {
        return std::nullopt;
    }

    return sha256({buf.data(), n});
}

struct Atom {
    Bytes pak;
    Bytes lic;
    Digest chain;
    Digest lane;
    Digest scratch;
    std::array<std::uint8_t, 80> msg;
    std::size_t msg_len;
    std::uint32_t ctr;
    Digest out;
    bool ok;

    Atom()
        : pak{}
        , lic{}
        , chain{}
        , lane{}
        , scratch{}
        , msg{}
        , msg_len{}
        , ctr{}
        , out{}
        , ok{ true }
    { }
};

void ks_guard(Atom& a)
{
    if (a.pak.size() < PAK_ANCHOR_OFF + PAK_ANCHOR_LEN || a.lic.size() < LIC_HEADER_LEN + 32) {
        a.ok = false;
    }
}

void ks_image(Atom& a)
{
    auto d{ image_digest() };
    if (!d) {
        a.ok = false;
        return;
    }

    a.scratch = *d;
}

void ks_anchor_key(Atom& a)
{
    a.lane = hmac_sha256(
        a.scratch,
        {reinterpret_cast<const std::uint8_t*>(OBF("onyx/binding")), ANCHOR_CTX_LEN}
    );
}

void ks_anchor_open(Atom& a)
{
    std::memcpy(a.chain.data(), a.pak.data() + PAK_ANCHOR_OFF, PAK_ANCHOR_LEN);
    chacha20_xor(
        a.lane,
        {reinterpret_cast<const std::uint8_t*>(OBF("onyx/lattice")), 12},
        a.chain
    );
}

void ks_round_msg(Atom& a)
{
    wr32le(a.msg.data(), a.ctr);
    std::memcpy(a.msg.data() + 4, a.pak.data() + PAK_SEED_OFF, PAK_SEED_LEN);
    std::memcpy(a.msg.data() + 4 + PAK_SEED_LEN, a.lic.data() + 5, LIC_TERM_LEN);
    a.msg_len = 4 + PAK_SEED_LEN + LIC_TERM_LEN;
}

void ks_round_mix(Atom& a)
{
    a.lane = hmac_sha256(a.chain, {a.msg.data(), a.msg_len});
    std::memcpy(a.chain.data(), a.lane.data(), a.chain.size());
}

void ks_fold(Atom& a)
{
    std::memcpy(a.scratch.data(), a.chain.data(), IMAGE_TAIL);
    std::memcpy(a.scratch.data() + IMAGE_TAIL, a.pak.data() + PAK_SEED_OFF, PAK_SEED_LEN);
    std::memcpy(a.scratch.data() + IMAGE_TAIL + PAK_SEED_LEN, a.lic.data() + 5, LIC_TERM_LEN);
}

void ks_expand(Atom& a)
{
    std::uint32_t st{ 0x2545f491u };
    int i{};

    for (i = 0; i < 32; i++) {
        st ^= st << 13;
        st ^= st >> 17;
        st ^= st << 5;
        a.out[i] = static_cast<std::uint8_t>(
            a.scratch[i] ^ static_cast<std::uint8_t>(st) ^ static_cast<std::uint8_t>(i * 0x1b)
        );
    }
}

using AtomFn = void (*)(Atom&);

constexpr AtomFn KS_HEAD[]{ ks_guard, ks_image, ks_anchor_key, ks_anchor_open };
constexpr AtomFn KS_ROUND[]{ ks_round_msg, ks_round_mix };
constexpr AtomFn KS_TAIL[]{ ks_fold, ks_expand };

void run_atoms(const AtomFn* prog, std::size_t n, Atom& a)
{
    for (std::size_t i{}; i < n && a.ok; i++) {
        prog[i](a);
    }
}

enum { TG_PRODUCT, TG_EDITION, TG_REVISION, TG_GRANT, TG_SKIP, TG_COUNT };

using TagFn = void (*)(Bytes, Ent&);

void tg_product(Bytes p, Ent& e)
{
    if (p.size() == 4) {
        e.product = rd32le(p.data());
    }
}

void tg_edition(Bytes p, Ent& e)
{
    if (p.size() == 4) {
        e.edition = rd32le(p.data());
    }
}

void tg_revision(Bytes p, Ent& e)
{
    if (p.size() == 4) {
        e.revision = rd32le(p.data());
    }
}

void tg_grant(Bytes p, Ent& e)
{
    if (p.size() == 4 && e.ngrants < ENT_MAX_GRANTS) {
        e.grants[e.ngrants++] = rd32le(p.data());
    }
}

void tg_skip(Bytes, Ent&)
{
    // ~
}

constexpr TagFn TAG_FN[TG_COUNT]{
    tg_product, tg_edition, tg_revision, tg_grant, tg_skip
};

int tg_index(std::uint8_t tag)
{
    switch (tag) {
    case T_PRODUCT:
        return TG_PRODUCT;
    case T_EDITION:
        return TG_EDITION;
    case T_REVISION:
        return TG_REVISION;
    case T_GRANT:
        return TG_GRANT;
    default:
        return TG_SKIP;
    }
}

bool tl_parse(Bytes rec, Ent& e)
{
    std::size_t i{};

    e = Ent{};
    while (i + 2 <= rec.size()) {
        std::uint8_t tag{ rec[i] };
        std::uint8_t len{ rec[i + 1] };
        std::size_t at{ i + 2 };

        if (at + len > rec.size()) {
            return false;
        }

        TAG_FN[tg_index(tag)](rec.subspan(at, len), e);
        i = at + len;
    }

    return true;
}

std::vector<std::uint8_t> tl_canonical(const Ent& e)
{
    std::vector<std::uint32_t> g{ e.grants.begin(), e.grants.begin() + e.ngrants };
    std::vector<std::uint8_t> out{};

    std::sort(g.begin(), g.end());
    g.erase(std::unique(g.begin(), g.end()), g.end());

    auto put{ [&out](std::uint8_t tag, std::uint32_t v) {
        out.push_back(tag);
        out.push_back(4);
        out.push_back(static_cast<std::uint8_t>(v));
        out.push_back(static_cast<std::uint8_t>(v >> 8));
        out.push_back(static_cast<std::uint8_t>(v >> 16));
        out.push_back(static_cast<std::uint8_t>(v >> 24));
    } };

    put(T_PRODUCT, e.product);
    put(T_EDITION, e.edition);
    put(T_REVISION, e.revision);

    for (std::uint32_t v : g) {
        put(T_GRANT, v);
    }

    return out;
}

struct Dlc {
    Digest key;
    Bytes canon;
    std::array<std::uint8_t, sizeof("veil/moonstone") - 1 + 4 + ENT_CANON_MAX> msg;
    std::size_t msg_len;
    Digest out;

    Dlc()
        : key{}
        , canon{}
        , msg{}
        , msg_len{}
        , out{}
    { }
};

void dlc_msg(Dlc& d, Bytes ctx)
{
    std::size_t n{ ctx.size() };

    std::memcpy(d.msg.data(), ctx.data(), n);
    wr32le(d.msg.data() + n, static_cast<std::uint32_t>(d.canon.size()));
    n += 4;
    std::memcpy(d.msg.data() + n, d.canon.data(), d.canon.size());
    d.msg_len = n + d.canon.size();
}

void dlc_v3_msg(Dlc& d)
{
    dlc_msg(d, {
        reinterpret_cast<const std::uint8_t*>(OBF("veil/obsidian")),
        sizeof("veil/obsidian") - 1
    });
}

void dlc_v3_mix(Dlc& d)
{
    d.out = hmac_sha256(d.key, {d.msg.data(), d.msg_len});
}

void dlc_v2_msg(Dlc& d)
{
    dlc_msg(d, {
        reinterpret_cast<const std::uint8_t*>(OBF("veil/moonstone")),
        sizeof("veil/moonstone") - 1
    });
}

void dlc_v2_mix(Dlc& d)
{
    Digest stream{ sha256(d.key) };

    d.out = sha256({d.msg.data(), d.msg_len});
    for (std::size_t i{}; i < d.out.size(); i++) {
        d.out[i] ^= stream[i];
    }
}

using DlcFn = void (*)(Dlc&);

constexpr DlcFn DLC_V3[]{ dlc_v3_msg, dlc_v3_mix };
constexpr DlcFn DLC_V2[]{ dlc_v2_msg, dlc_v2_mix };

Digest run_dlc(const DlcFn* prog, const Digest& key, Bytes canon)
{
    Dlc d{};

    d.key = key;
    d.canon = canon;
    for (DlcFn fn : {prog[0], prog[1]}) {
        fn(d);
    }

    return d.out;
}
}

std::optional<Digest> ent_mac_key(Bytes pak, Bytes lic)
{
    Atom a{};

    a.pak = pak;
    a.lic = lic;

    run_atoms(KS_HEAD, std::size(KS_HEAD), a);
    for (std::uint32_t i{}; i < ANCHOR_ROUNDS && a.ok; i++) {
        a.ctr = i;
        run_atoms(KS_ROUND, std::size(KS_ROUND), a);
    }

    run_atoms(KS_TAIL, std::size(KS_TAIL), a);

    if (!a.ok) {
        return std::nullopt;
    }

    return a.out;
}

std::optional<Entitlement> ent_verify(Bytes lic, const Digest& key)
{
    Ent e{};
    std::size_t rlen{};

    if (lic.size() < LIC_HEADER_LEN + 32) {
        return std::nullopt;
    }

    if (std::memcmp(lic.data(), OBF("ELIC"), 4) != 0) {
        return std::nullopt;
    }

    if (lic[4] != LIC_VERSION) {
        return std::nullopt;
    }

    rlen = static_cast<std::size_t>(lic[5]) | (static_cast<std::size_t>(lic[6]) << 8);
    if (lic.size() != LIC_HEADER_LEN + rlen + 32) {
        return std::nullopt;
    }

    if (!tl_parse(lic.subspan(LIC_HEADER_LEN, rlen), e)) {
        return std::nullopt;
    }

    std::vector<std::uint8_t> canon{ tl_canonical(e) };
    if (canon.empty() || canon.size() > ENT_CANON_MAX) {
        return std::nullopt;
    }

    Digest calc{ hmac_sha256(key, canon) };
    if (!crypto_equal(calc, lic.subspan(LIC_HEADER_LEN + rlen, 32))) {
        return std::nullopt;
    }

    return Entitlement{e, std::move(canon)};
}

std::uint32_t ent_grant_mask(const Ent& e)
{
    std::uint32_t m{};

    for (int i{}; i < e.ngrants; i++) {
        m |= 1u << (e.grants[i] & 31u);
    }

    return m;
}

Digest ent_dlc_key(const Digest& key, Bytes canon)
{
    return run_dlc(DLC_V3, key, canon);
}

Digest ent_dlc_key_alt(const Digest& key, Bytes canon)
{
    return run_dlc(DLC_V2, key, canon);
}
