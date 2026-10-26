#pragma once
#include <string>
#include <string_view>
#include <vector>

namespace elola {
std::string html_escape(std::string_view s);
std::string load_template(const std::string& path);
std::string fill_template(
    std::string tpl,
    const std::vector<std::pair<std::string, std::string>>& vars
);
}
