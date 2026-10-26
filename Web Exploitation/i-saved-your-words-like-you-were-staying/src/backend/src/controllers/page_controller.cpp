#include <httplib.h>

#include "controllers/page_controller.hpp"
#include "middleware/security_headers.hpp"
#include "util/session.hpp"

namespace elola {
namespace {
void send_page(httplib::Response& res, const std::string& tpl)
{
    apply_security_headers(res, content_security_policy_app());
    res.set_header("Content-Type", "text/html; charset=utf-8");
    res.set_content(tpl, "text/html");
}

void redirect(httplib::Response& res, const char* location)
{
    res.status = 302;
    res.set_header("Location", location);
}
}

void PageController::handle_landing(const httplib::Request& req, httplib::Response& res)
{
    send_page(res, landing_tpl_);
}

void PageController::handle_home(const httplib::Request& req, httplib::Response& res)
{
    if (!session_user(auth_, req)) {
        redirect(res, "/login");
        return;
    }

    send_page(res, home_tpl_);
}

void PageController::handle_login_page(const httplib::Request& req, httplib::Response& res)
{
    if (session_user(auth_, req)) {
        redirect(res, "/app");
        return;
    }

    send_page(res, login_tpl_);
}

void PageController::handle_register_page(const httplib::Request& req, httplib::Response& res)
{
    if (session_user(auth_, req)) {
        redirect(res, "/app");
        return;
    }

    send_page(res, register_tpl_);
}

void PageController::handle_appearance_page(const httplib::Request& req, httplib::Response& res)
{
    if (!session_user(auth_, req)) {
        redirect(res, "/login");
        return;
    }

    send_page(res, appearance_tpl_);
}
}
