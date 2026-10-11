#pragma once
#include <string>
#include <string_view>

namespace elola {
inline std::string_view content_security_policy()
{
    return "default-src 'none'; script-src 'none'; style-src 'self' https:; font-src https: data:; img-src https: data:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
}

inline std::string_view content_security_policy_app()
{
    return "default-src 'self'; script-src 'self'; style-src 'self' https:; font-src https: data:; img-src https: data:; object-src 'none'; base-uri 'none'; form-action 'self'";
}

inline void apply_security_headers(auto& res, std::string_view csp = content_security_policy())
{
    res.set_header("Content-Security-Policy", std::string{ csp });
    res.set_header("Cross-Origin-Opener-Policy", "same-origin");
    res.set_header("Cross-Origin-Resource-Policy", "same-origin");
    res.set_header("X-Content-Type-Options", "nosniff");
    res.set_header("Referrer-Policy", "no-referrer");
}
}
