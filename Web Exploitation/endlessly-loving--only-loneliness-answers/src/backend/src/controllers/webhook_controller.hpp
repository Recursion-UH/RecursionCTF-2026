#pragma once
#include <httplib.h>

#include "services/auth_store.hpp"
#include "services/hook_log.hpp"

namespace elola {
class WebhookController {
public:
    WebhookController(HookLog& hooks, AuthStore& auth)
        : hooks_{ hooks }
        , auth_{ auth }
    {}

    void handle_webhook_log(const httplib::Request& req, httplib::Response& res);

private:
    HookLog& hooks_;
    AuthStore& auth_;
};
}
