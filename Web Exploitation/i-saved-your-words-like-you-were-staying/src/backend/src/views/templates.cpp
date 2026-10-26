#include "views/templates.hpp"

#include <fstream>
#include <sstream>
#include <stdexcept>
#include <string_view>

namespace elola {
std::string html_escape(std::string_view s)
{
    std::string out{};
    out.reserve(s.size());

    for (char c : s) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            default: out += c;
        }
    }

    return out;
}

std::string load_template(const std::string& path)
{
    std::ifstream f{ path, std::ios::binary };
    if (!f) {
        throw std::runtime_error("missing template: " + path);
    }

    std::stringstream ss{};
    ss << f.rdbuf();
    return ss.str();
}

std::string fill_template(
    std::string tpl,
    const std::vector<std::pair<std::string, std::string>>& vars
) {
    for (auto const& [key, val] : vars) {
        std::string ph{ "{{" + key + "}}" };
        std::string::size_type pos{ 0 };
        while ((pos = tpl.find(ph, pos)) != std::string::npos) {
            tpl.replace(pos, ph.size(), val);
            pos += val.size();
        }
    }

    return tpl;
}
}
