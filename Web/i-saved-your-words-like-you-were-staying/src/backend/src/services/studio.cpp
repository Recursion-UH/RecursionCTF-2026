#include "services/studio.hpp"

#include <arpa/inet.h>
#include <netdb.h>
#include <netinet/in.h>
#include <sys/socket.h>

#include <cctype>
#include <cstring>

#include "services/theme_compiler.hpp"

namespace elola {
namespace {
bool iequals_at(std::string_view s, std::size_t pos, std::string_view needle)
{
    if (pos + needle.size() > s.size()) {
        return false;
    }

    for (std::size_t i{ 0 }; i < needle.size(); ++i) {
        if (std::tolower(static_cast<unsigned char>(s[pos + i]))
            != std::tolower(static_cast<unsigned char>(needle[i]))) {
            return false;
        }
    }

    return true;
}

// Removes <tag ...> ... </tag> (inclusive) for a given tag name, case-insensitively.
void strip_element(std::string& s, std::string_view tag)
{
    std::string open{ "<" };
    open += tag;
    std::string close{ "</" };
    close += tag;

    std::size_t pos{ 0 };
    while (true) {
        std::size_t at{ std::string::npos };
        for (std::size_t i{ pos }; i + open.size() <= s.size(); ++i) {
            if (iequals_at(s, i, open)) {
                at = i;
                break;
            }
        }
        if (at == std::string::npos) {
            break;
        }

        std::size_t end{ std::string::npos };
        for (std::size_t i{ at }; i + close.size() <= s.size(); ++i) {
            if (iequals_at(s, i, close)) {
                end = i;
                break;
            }
        }
        if (end == std::string::npos) {
            s.erase(at);
            break;
        }

        std::size_t erase_end{ end + close.size() };
        if (erase_end < s.size() && s[erase_end] == '>') {
            ++erase_end;
        }

        s.erase(at, erase_end - at);
        // Rescan from before the cut: stripped inner tags can rebuild one at the seam.
        pos = at > open.size() ? at - open.size() : 0;
    }
}

bool host_is_private(std::string_view host)
{
    std::string h{ host };
    if (h.size() >= 2 && h.front() == '[' && h.back() == ']') {
        h = h.substr(1, h.size() - 2);
    }

    addrinfo hints{};
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    addrinfo* res{ nullptr };
    if (getaddrinfo(h.c_str(), nullptr, &hints, &res) != 0) {
        // Unresolvable: refuse rather than risk a later rebind.
        return true;
    }

    bool private_host{ false };
    for (addrinfo* ai{ res }; ai != nullptr && !private_host; ai = ai->ai_next) {
        if (ai->ai_family == AF_INET) {
            auto* in{ reinterpret_cast<sockaddr_in*>(ai->ai_addr) };
            uint32_t ip{ ntohl(in->sin_addr.s_addr) };
            uint8_t a{ static_cast<uint8_t>(ip >> 24) };
            uint8_t b{ static_cast<uint8_t>(ip >> 16) };
            private_host = a == 0 || a == 10 || a == 127 || a >= 224
                || (a == 169 && b == 254) || (a == 172 && b >= 16 && b <= 31)
                || (a == 192 && b == 168) || (a == 100 && b >= 64 && b <= 127);
        } else if (ai->ai_family == AF_INET6) {
            auto* in6{ reinterpret_cast<sockaddr_in6*>(ai->ai_addr) };
            const uint8_t* p{ in6->sin6_addr.s6_addr };
            bool loopback{ true };
            for (int i{ 0 }; i < 15; ++i) {
                if (p[i] != 0) {
                    loopback = false;
                    break;
                }
            }
            loopback = loopback && p[15] == 1;
            bool ula{ (p[0] & 0xFE) == 0xFC };
            bool linklocal{ p[0] == 0xFE && (p[1] & 0xC0) == 0x80 };
            private_host = loopback || ula || linklocal;
        }
    }

    freeaddrinfo(res);
    return private_host;
}
}

std::string sanitize_embed(std::string_view html)
{
    std::string s{ html };
    for (auto tag : { "script", "iframe", "object", "embed", "style", "link", "base", "meta" }) {
        strip_element(s, tag);
    }

    // Strip event handlers and javascript: URLs.
    std::string out{};
    out.reserve(s.size());
    for (std::size_t i{ 0 }; i < s.size();) {
        if (iequals_at(s, i, "javascript:")) {
            i += 11;
            continue;
        }

        bool on_handler{ (s[i] == 'o' || s[i] == 'O') && i + 2 < s.size()
            && (s[i + 1] == 'n' || s[i + 1] == 'N')
            && std::isalpha(static_cast<unsigned char>(s[i + 2])) };
        if (on_handler) {
            auto eq{ s.find('=', i) };
            if (eq != std::string::npos && eq - i < 20) {
                i = eq + 1;
                while (i < s.size() && (s[i] == ' ' || s[i] == '\t')) {
                    ++i;
                }
                if (i < s.size() && (s[i] == '"' || s[i] == '\'')) {
                    char q{ s[i++] };
                    while (i < s.size() && s[i] != q) {
                        ++i;
                    }
                    if (i < s.size()) {
                        ++i;
                    }
                } else {
                    while (i < s.size() && s[i] != ' ' && s[i] != '>') {
                        ++i;
                    }
                }
                continue;
            }
        }

        out += s[i++];
    }

    return out;
}

bool is_webhook_url(std::string_view url)
{
    if (url.size() > 2048 || !url_ok(url)) {
        return false;
    }

    if (url.substr(0, 8) != "https://") {
        return false;
    }

    std::string_view rest{ url.substr(8) };
    auto slash{ rest.find('/') };
    std::string_view hostport{ rest.substr(0, slash) };
    if (hostport.empty()) {
        return false;
    }

    auto colon{ hostport.rfind(':') };
    auto close{ hostport.rfind(']') };
    if (colon != std::string_view::npos && (close == std::string_view::npos || colon > close)) {
        hostport = hostport.substr(0, colon);
    }

    if (hostport.empty()) {
        return false;
    }

    return !host_is_private(hostport);
}
}
