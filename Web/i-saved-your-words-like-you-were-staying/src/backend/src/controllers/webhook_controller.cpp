#include <httplib.h>

#include "controllers/webhook_controller.hpp"
#include "util/json.hpp"
#include "util/session.hpp"

namespace elola {
void WebhookController::handle_webhook_log(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "auth required");
        return;
    }

    nlohmann::json out = nlohmann::json::array();
    for (auto& event : hooks_.for_user(*user)) {
        out.push_back(std::move(event));
    }

    res.set_header("Cache-Control", "no-store");
    res.set_content(out.dump(), "application/json");
}
}
