#pragma once
#include <string>
#include <string_view>
#include <vector>

namespace elola {
std::string render_markdown(std::string_view md);
std::vector<std::string> note_links(std::string_view md);
}
