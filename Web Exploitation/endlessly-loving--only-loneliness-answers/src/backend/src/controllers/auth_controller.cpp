#include <cctype>

#include <httplib.h>

#include "controllers/auth_controller.hpp"
#include "util/json.hpp"
#include "util/session.hpp"

namespace elola {
namespace {
bool valid_username(const std::string& u)
{
    if (u.size() < 3 || u.size() > 32) {
        return false;
    }

    return std::ranges::all_of(u, [](unsigned char c) {
        return std::isalnum(c) != 0 || c == '_' || c == '-';
    });
}

std::string rand_session_cookie(const std::string& token)
{
    return "session=" + token + "; HttpOnly; SameSite=Lax; Path=/";
}
}

#if 0
void AuthController::seed_account(
    const std::string& username,
    const std::string& password,
    const std::string& plan
) {
    if (!valid_username(username) || password.size() < 3 || !plan_by_id(plan)) {
        return;
    }

    if (!auth_.register_user(username, password)) {
        return;
    }

    auth_.set_plan(username, plan);

    for (auto& [title, markdown] : welcome_notes(username)) {
        notes_.create_note(title, markdown, username);
    }

    info("seeded account user=" + username + " plan=" + plan);
}
#endif

void AuthController::handle_register(const httplib::Request& req, httplib::Response& res)
{
    auto body{ json_object(req) };
    if (!body) {
        json_error(res, 422, "Json body required");
        return;
    }

    auto u{ body->find("username") };
    auto p{ body->find("password") };
    if (u == body->end() || p == body->end() || !u->is_string() || !p->is_string()) {
        json_error(res, 422, "Username and password required");
        return;
    }

    auto username{ u->get<std::string>() };
    auto password{ p->get<std::string>() };
    if (!valid_username(username) || password.size() < 3 || password.size() > 128) {
        json_error(res, 422, "Invalid username or password");
        return;
    }

    if (!auth_.register_user(username, password)) {
        json_error(res, 409, "Username taken");
        return;
    }

    for (auto& [title, markdown] : welcome_notes(username)) {
        notes_.create_note(title, markdown, username);
    }

    auto token{ auth_.login(username, password) };
    if (!token) {
        json_error(res, 500, "Could not create session");
        return;
    }

    res.set_header("Set-Cookie", rand_session_cookie(*token));
    res.set_content(R"({"ok":true})", "application/json");
}

void AuthController::handle_login(const httplib::Request& req, httplib::Response& res)
{
    auto body{ json_object(req) };
    if (!body) {
        json_error(res, 422, "Json body required");
        return;
    }

    auto u{ body->find("username") };
    auto p{ body->find("password") };
    if (u == body->end() || p == body->end() || !u->is_string() || !p->is_string()) {
        json_error(res, 422, "Username and password required");
        return;
    }

    auto token{ auth_.login(u->get<std::string>(), p->get<std::string>()) };
    if (!token) {
        json_error(res, 401, "Bad credentials");
        return;
    }

    res.set_header("Set-Cookie", rand_session_cookie(*token));
    res.set_content(R"({"ok":true})", "application/json");
}

void AuthController::handle_logout(const httplib::Request& req, httplib::Response& res)
{
    if (auto token{ session_token(req) }) {
        auth_.revoke(*token);
    }

    res.set_header("Set-Cookie", "session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
    res.set_content(R"({"ok":true})", "application/json");
}
}
