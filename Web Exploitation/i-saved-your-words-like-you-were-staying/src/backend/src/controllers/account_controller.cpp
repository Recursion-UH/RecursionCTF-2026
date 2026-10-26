#include <string>
#include <vector>

#include <httplib.h>

#include "controllers/account_controller.hpp"
#include "services/plans.hpp"
#include "util/json.hpp"
#include "util/session.hpp"

namespace elola {
void AccountController::handle_account(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "Authentication required");
        return;
    }

    auto plan{ auth_.plan_for(*user) };
    auto const& info{ plan_or_default(plan) };

    auto caps_json{ [](const std::vector<std::string_view>& caps) {
        nlohmann::json arr = nlohmann::json::array();
        for (auto c : caps) {
            arr.push_back(std::string{ c });
        }

        return arr;
    } };

    nlohmann::json out{};
    out["username"] = *user;
    out["plan"] = plan;
    out["capabilities"] = caps_json(info.caps);

    nlohmann::json catalog = nlohmann::json::array();
    for (auto const& p : plans()) {
        nlohmann::json e{};
        e["id"] = std::string{ p.id };
        e["name"] = std::string{ p.name };
        e["price"] = std::string{ p.price };
        e["blurb"] = std::string{ p.blurb };
        e["capabilities"] = caps_json(p.caps);
        catalog.push_back(std::move(e));
    }

    out["plans"] = std::move(catalog);
    res.set_content(out.dump(), "application/json");
}

void AccountController::handle_billing_plan(const httplib::Request& req, httplib::Response& res)
{
    auto body{ json_object(req) };
    if (!body) {
        json_error(res, 422, "Json body required");
        return;
    }

    auto type{ body->value("type", std::string{}) };
    auto data{ body->find("data") };
    if (type != "checkout.session.completed" || data == body->end() || !data->is_object()) {
        json_error(res, 422, "Unsupported event");
        return;
    }

    auto account{ data->value("account", std::string{}) };
    auto plan{ data->value("plan", std::string{}) };
    auto status{ data->value("payment_status", std::string{}) };
    if (account.empty() || status != "paid" || !plan_by_id(plan)) {
        json_error(res, 422, "Invalid payment");
        return;
    }

    if (!auth_.set_plan(account, plan)) {
        json_error(res, 404, "No such account");
        return;
    }

    nlohmann::json out{};
    out["ok"] = true;
    out["plan"] = plan;
    res.set_content(out.dump(), "application/json");
}
}
