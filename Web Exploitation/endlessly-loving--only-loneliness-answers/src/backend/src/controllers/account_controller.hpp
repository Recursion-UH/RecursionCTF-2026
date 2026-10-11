#pragma once
#include <httplib.h>

#include "services/auth_store.hpp"

namespace elola {
class AccountController {
public:
    explicit AccountController(AuthStore& auth)
        : auth_{ auth }
    {}

    void handle_account(const httplib::Request& req, httplib::Response& res);
    void handle_billing_plan(const httplib::Request& req, httplib::Response& res);

private:
    AuthStore& auth_;
};
}
