#pragma once
#include <shared_mutex>
#include <string>
#include <string_view>
#include <unordered_map>

#include "services/theme_compiler.hpp"

namespace elola {
class ThemeStore {
public:
    BrandingPrefs get(std::string_view user) const
    {
        std::shared_lock lock{ mu_ };
        auto it{ m_.find(std::string{ user }) };
        return it == m_.end() ? BrandingPrefs{ "#3aa99f", "#1c1b1a", "" } : it->second;
    }

    void set(std::string_view user, BrandingPrefs prefs)
    {
        std::unique_lock lock{ mu_ };
        m_[std::string{ user }] = std::move(prefs);
    }

private:
    mutable std::shared_mutex mu_;
    std::unordered_map<std::string, BrandingPrefs> m_;
};
}
