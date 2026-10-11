#pragma once
#include <chrono>
#include <ctime>
#include <iomanip>
#include <iostream>
#include <string>
#include <string_view>

namespace elola {
inline void log_line(std::string_view level, const std::string& msg)
{
    std::time_t t{ std::chrono::system_clock::to_time_t(std::chrono::system_clock::now()) };
    std::tm tm{};
#if defined(_WIN32)
    gmtime_s(&tm, &t);
#else
    gmtime_r(&t, &tm);
#endif
    std::clog << std::put_time(&tm, "%Y-%m-%dT%H:%M:%SZ") << " [" << level << "] " << msg << "\n";
}

inline void info(const std::string& msg)
{
    log_line("info", msg);
}
}
