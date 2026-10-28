#pragma once
#include <httplib.h>

#include "services/auth_store.hpp"
#include "services/theme_store.hpp"

namespace elola {
class ThemeController {
public:
    ThemeController(ThemeStore& themes, AuthStore& auth)
        : themes_{ themes }
        , auth_{ auth }
    {}

    void handle_get_theme(const httplib::Request& req, httplib::Response& res);
    void handle_patch_theme(const httplib::Request& req, httplib::Response& res);
    void handle_theme_css(const httplib::Request& req, httplib::Response& res);
    void handle_embed(const httplib::Request& req, httplib::Response& res);

private:
    ThemeStore& themes_;
    AuthStore& auth_;
};
}
