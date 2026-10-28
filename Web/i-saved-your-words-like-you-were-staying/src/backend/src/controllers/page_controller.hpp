#pragma once
#include <string>

#include <httplib.h>

#include "services/auth_store.hpp"

namespace elola {
class PageController {
public:
    PageController(
        AuthStore& auth,
        std::string landing_tpl,
        std::string home_tpl,
        std::string login_tpl,
        std::string register_tpl,
        std::string appearance_tpl
    )
        : auth_{ auth }
        , landing_tpl_{ std::move(landing_tpl) }
        , home_tpl_{ std::move(home_tpl) }
        , login_tpl_{ std::move(login_tpl) }
        , register_tpl_{ std::move(register_tpl) }
        , appearance_tpl_{ std::move(appearance_tpl) }
    {}

    void handle_landing(const httplib::Request& req, httplib::Response& res);
    void handle_home(const httplib::Request& req, httplib::Response& res);
    void handle_login_page(const httplib::Request& req, httplib::Response& res);
    void handle_register_page(const httplib::Request& req, httplib::Response& res);
    void handle_appearance_page(const httplib::Request& req, httplib::Response& res);

private:
    AuthStore& auth_;
    std::string landing_tpl_;
    std::string home_tpl_;
    std::string login_tpl_;
    std::string register_tpl_;
    std::string appearance_tpl_;
};
}
