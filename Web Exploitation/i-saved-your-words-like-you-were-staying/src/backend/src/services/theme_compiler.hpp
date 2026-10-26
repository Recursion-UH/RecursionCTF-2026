#pragma once
#include <string>
#include <string_view>

namespace elola {
struct BrandingPrefs {
  std::string accent;
  std::string gutter;
  std::string custom_css;
  std::string font_url;
  std::string image_url;
  std::string font_preset;
  bool wrap = false;
  bool focus = false;
  bool progress = true;
  std::string html_embed;
  std::string js_snippet;
  std::string webhook_url;
};

bool is_hex6(std::string_view s);
bool css_ok(std::string_view s);
bool url_ok(std::string_view s);
bool is_image_url(std::string_view s);
std::string compile_theme(const BrandingPrefs& prefs);
}
