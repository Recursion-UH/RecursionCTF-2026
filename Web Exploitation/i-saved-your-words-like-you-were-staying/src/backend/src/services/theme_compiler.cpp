#include <algorithm>
#include <array>
#include <cctype>

#include "services/theme_compiler.hpp"

namespace elola {
bool is_hex6(std::string_view s)
{
    if (s.size() != 7 || s[0] != '#') {
        return false;
    }

    return std::ranges::all_of(s.substr(1), [](unsigned char c) {
        return std::isxdigit(c) != 0;
    });
}

bool css_ok(std::string_view s)
{
    static constexpr std::array<std::string_view, 9> kDenied = {
        "<", ">", "\"", "'", "&", "script", "javascript:", "expression", "@import"
    };

    auto has_ci = [](std::string_view hay, std::string_view needle) {
        auto it = std::search(
            hay.begin(), hay.end(), needle.begin(), needle.end(),
            [](unsigned char a, unsigned char b) {
                return std::tolower(a) == std::tolower(b);
            }
        );
        return it != hay.end();
    };

    for (auto const& b : kDenied) {
        if (has_ci(s, b)) {
            return false;
        }
    }

    return true;
}

bool url_ok(std::string_view s)
{
    if (s.empty() || s.size() > 2048) {
        return false;
    }

    bool scheme = s.starts_with("https://") || s.starts_with("http://")
        || s.starts_with("data:");
    if (!scheme) {
        return false;
    }

    static constexpr std::string_view kSafe{ "-._~:/?#[]@!$&*+,;=%" };
    return std::ranges::all_of(s, [](unsigned char c) {
        return std::isalnum(c) != 0
            || kSafe.find(static_cast<char>(c)) != std::string_view::npos;
    });
}

bool is_image_url(std::string_view s)
{
    if (!url_ok(s)) {
        return false;
    }

    if (s.starts_with("data:")) {
        return true;
    }

    std::string lower{ s };
    std::ranges::transform(lower, lower.begin(), [](unsigned char c) {
        return static_cast<char>(std::tolower(c));
    });

    static constexpr std::array<std::string_view, 6> kExt = {
        ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"
    };
    return std::ranges::any_of(kExt, [&](std::string_view e) {
        return lower.ends_with(e);
    });
}

std::string compile_theme(const BrandingPrefs& p)
{
    std::string out{ ":root{--accent:" + p.accent + ";--gutter:" + p.gutter + ";}" };

    if (!p.font_url.empty()) {
        out += "@font-face{font-family:PlusPlusBrand;src:url(" + p.font_url + ");}";
        out += "body,.markdown-body{font-family:PlusPlusBrand,-apple-system,'Segoe UI',sans-serif;}";
    } else if (p.font_preset == "sans") {
        out += "body,.markdown-body{font-family:-apple-system,'Segoe UI',system-ui,sans-serif;}";
    } else if (p.font_preset == "mono") {
        out += "body,.markdown-body{font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;}";
    } else if (p.font_preset == "serif") {
        out += "body,.markdown-body{font-family:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif;}";
    }

    if (!p.image_url.empty()) {
        out += "body{background-image:url(" + p.image_url + ");background-size:cover;background-position:center;background-attachment:fixed;}";
    }

    if (!p.progress) {
        out += ".reading-progress{display:none;}";
    }

    if (p.wrap) {
        out += ".markdown-body pre{white-space:pre-wrap;overflow-x:hidden;}";
    }

    if (p.focus) {
        out += ".markdown-body p,.markdown-body h2,.markdown-body h3,.markdown-body h4{opacity:.45;}";
        out += ".markdown-body p:hover,.markdown-body h2:hover,.markdown-body h3:hover,.markdown-body h4:hover{opacity:1;}";
    }

    out += p.custom_css;
    return out;
}
}
