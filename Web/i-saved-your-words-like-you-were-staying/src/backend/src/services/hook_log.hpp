#pragma once
#include <deque>
#include <shared_mutex>
#include <string>
#include <unordered_map>
#include <vector>

#include <nlohmann/json.hpp>

namespace elola {
class HookLog {
public:
    void record(const std::string& user, nlohmann::json event)
    {
        std::unique_lock lock{ mu_ };
        auto& log{ m_[user] };
        log.push_back(std::move(event));
        while (log.size() > 20) {
            log.pop_front();
        }
    }

    std::vector<nlohmann::json> for_user(const std::string& user) const
    {
        std::shared_lock lock{ mu_ };
        auto it{ m_.find(user) };
        if (it == m_.end()) {
            return {};
        }

        return { it->second.begin(), it->second.end() };
    }

private:
    mutable std::shared_mutex mu_;
    std::unordered_map<std::string, std::deque<nlohmann::json>> m_;
};
}
