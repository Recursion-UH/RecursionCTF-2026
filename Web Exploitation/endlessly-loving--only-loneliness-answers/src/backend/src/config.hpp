#pragma once
#include <cstddef>
#include <cstdlib>
#include <string>
#include <string_view>

namespace elola {
inline int listen_port()
{
  const char* p{ std::getenv("PORT") };
  return p ? std::atoi(p) : 3000;
}

inline std::string compliance_token()
{
  const char* f{ std::getenv("FLAG") };
  return f ? f : "RECURSION{REDACTED}";
}

inline std::string bot_service_url()
{
  const char* b{ std::getenv("BOT_URL") };
  return b ? b : "http://bot:3000";
}

inline std::string bot_token()
{
  const char* t{ std::getenv("BOT_TOKEN") };
  return t ? t : "ztzwashere";
}

inline constexpr std::size_t kMaxBodyBytes{ 8192 };
inline constexpr std::size_t kMaxThemeBytes{ 8192 };

inline constexpr std::string_view kPrivateNoteId{ "1" };
}
