#pragma once
#include <string>
#include <string_view>

namespace elola {
std::string sanitize_embed(std::string_view html);
bool is_webhook_url(std::string_view url);
}
