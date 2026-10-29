#pragma once
#include <cctype>
#include <optional>
#include <string>
#include <string_view>

#include <httplib.h>

#include "services/auth_store.hpp"

namespace elola {
inline std::optional<std::string> session_token(const httplib::Request& req)
{
    std::string cookie_owned{ req.get_header_value("Cookie") };
    std::string_view cookie{ cookie_owned };
    constexpr std::string_view kName{ "session=" };

    std::size_t pos{ 0 };
    while (pos < cookie.size()) {
        std::size_t semi{ cookie.find(';', pos) };
        std::string_view pair{ 
            cookie.substr(pos, semi == std::string_view::npos ? std::string_view::npos : semi - pos) 
        };
        pos = semi == std::string_view::npos ? cookie.size() : semi + 1;

        while (!pair.empty() && pair.front() == ' ') {
            pair.remove_prefix(1);
        }

        if (pair.size() > kName.size() && pair.substr(0, kName.size()) == kName) {
            std::string token{ pair.substr(kName.size()) };
            while (!token.empty() && std::isspace(static_cast<unsigned char>(token.back()))) {
                token.pop_back();
            }

            if (token.empty()) {
                return std::nullopt;
            }

            return token;
        }
    }

    return std::nullopt;
}

inline std::optional<std::string> session_user(const AuthStore& auth, const httplib::Request& req)
{
    auto token{ session_token(req) };
    if (!token) {
        return std::nullopt;
    }

    return auth.user_for(*token);
}
}
