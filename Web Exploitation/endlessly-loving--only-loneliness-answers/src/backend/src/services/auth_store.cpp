#include <openssl/crypto.h>
#include <openssl/rand.h>
#include <openssl/sha.h>

#include <cctype>
#include <mutex>
#include <vector>

#include "services/auth_store.hpp"

namespace elola {
namespace {
std::string random_hex(int nbytes)
{
    std::vector<unsigned char> buf(nbytes);
    if (RAND_bytes(buf.data(), nbytes) != 1) {
        return {};
    }

    static constexpr char kHex[] = "0123456789abcdef";

    std::string out{};
    out.reserve(nbytes * 2);

    for (auto b : buf) {
        out += kHex[b >> 4];
        out += kHex[b & 0xf];
    }

    return out;
}

std::string sha256_hex(const std::string& data)
{
    unsigned char digest[SHA256_DIGEST_LENGTH];
    SHA256(reinterpret_cast<const unsigned char*>(data.data()), data.size(), digest);

    static constexpr char kHex[] = "0123456789abcdef";

    std::string out{};
    out.reserve(SHA256_DIGEST_LENGTH * 2);

    for (auto b : digest) {
        out += kHex[b >> 4];
        out += kHex[b & 0xf];
    }

    return out;
}
}

bool AuthStore::register_user(const std::string& user, const std::string& pass)
{
    std::unique_lock lock{ mu_ };

    if (users_.contains(user)) {
        return false;
    }

    auto salt{ random_hex(16) };
    if (salt.empty()) {
        return false;
    }

    users_[user] = User{ salt, sha256_hex(salt + pass), "free" };
    return true;
}

std::string AuthStore::plan_for(const std::string& user) const
{
    std::shared_lock lock{ mu_ };

    auto it{ users_.find(user) };
    return it == users_.end() ? std::string{ "free" } : it->second.plan;
}

bool AuthStore::set_plan(const std::string& user, const std::string& plan)
{
    std::unique_lock lock{ mu_ };

    auto it{ users_.find(user) };
    if (it == users_.end()) {
        return false;
    }

    it->second.plan = plan;
    return true;
}

std::optional<std::string> AuthStore::login(const std::string& user, const std::string& pass)
{
    std::unique_lock lock{ mu_ };

    auto it{ users_.find(user) };
    if (it == users_.end()) {
        return std::nullopt;
    }

    auto want{ sha256_hex(it->second.salt + pass) };
    auto& have{ it->second.hash };
    if (
        have.size() != want.size() ||
        CRYPTO_memcmp(have.data(), want.data(), have.size()) != 0
    ) {
        return std::nullopt;
    }

    auto token{ random_hex(32) };
    if (token.empty()) {
        return std::nullopt;
    }

    sessions_[token] = user;
    return token;
}

std::optional<std::string> AuthStore::user_for(const std::string& token) const
{
    std::shared_lock lock{ mu_ };

    auto it{ sessions_.find(token) };
    if (it == sessions_.end()) {
        return std::nullopt;
    }

    return it->second;
}

void AuthStore::revoke(const std::string& token)
{
    std::unique_lock lock{ mu_ };
    sessions_.erase(token);
}
}
