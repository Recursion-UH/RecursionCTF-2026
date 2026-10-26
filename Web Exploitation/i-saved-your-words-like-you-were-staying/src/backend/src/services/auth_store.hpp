#pragma once
#include <optional>
#include <shared_mutex>
#include <string>
#include <unordered_map>

#include "models/user.hpp"

namespace elola {
class AuthStore {
public:
    bool register_user(const std::string& user, const std::string& pass);
    std::optional<std::string> login(const std::string& user, const std::string& pass);
    std::optional<std::string> user_for(const std::string& token) const;
    void revoke(const std::string& token);

    std::string plan_for(const std::string& user) const;
    bool set_plan(const std::string& user, const std::string& plan);

private:
    mutable std::shared_mutex mu_;
    std::unordered_map<std::string, User> users_;
    std::unordered_map<std::string, std::string> sessions_;
};
}
