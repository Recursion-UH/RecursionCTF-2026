#pragma once
#include <optional>
#include <string_view>

#include <httplib.h>
#include <nlohmann/json.hpp>

namespace elola {
inline std::optional<nlohmann::json> json_object(const httplib::Request& req)
{
    nlohmann::json body{};
    try {
        body = nlohmann::json::parse(req.body);
    } catch (const std::exception&) {
        return std::nullopt;
    }

    if (!body.is_object()) {
        return std::nullopt;
    }

    return body;
}

inline void json_error(httplib::Response& res, int status, std::string_view message)
{
    res.status = status;
    res.set_content(nlohmann::json{ { "error", message } }.dump(), "application/json");
}
}
