#include <string>

#include <httplib.h>

#include "config.hpp"
#include "controllers/account_controller.hpp"
#include "controllers/auth_controller.hpp"
#include "controllers/notes_controller.hpp"
#include "controllers/page_controller.hpp"
#include "controllers/theme_controller.hpp"
#include "controllers/view_controller.hpp"
#include "controllers/webhook_controller.hpp"
#include "services/auth_store.hpp"
#include "services/hook_log.hpp"
#include "services/note_store.hpp"
#include "services/theme_store.hpp"
#include "util/log.hpp"
#include "views/templates.hpp"

int main()
{
    std::string landing_tpl{};
    std::string home_tpl{};
    std::string note_tpl{};
    std::string login_tpl{};
    std::string register_tpl{};
    std::string appearance_tpl{};

    try {
        landing_tpl = elola::load_template("./templates/landing.html");
        home_tpl = elola::load_template("./templates/home.html");
        note_tpl = elola::load_template("./templates/note.html");
        login_tpl = elola::load_template("./templates/login.html");
        register_tpl = elola::load_template("./templates/register.html");
        appearance_tpl = elola::load_template("./templates/appearance.html");
    } catch (const std::exception& e) {
        elola::log_line("error", e.what());
        return 1;
    }

    elola::info("Templates loaded");

    elola::NoteStore notes{};
    elola::AuthStore auth{};
    elola::ThemeStore themes{};
    elola::HookLog hooks{};

    elola::PageController pages{ auth, landing_tpl, home_tpl, login_tpl, register_tpl, appearance_tpl };
    elola::AuthController authc{ notes, auth };
    elola::AccountController account{ auth };
    elola::NotesController notesc{ notes, auth, themes, hooks };
    elola::ThemeController themec{ themes, auth };
    elola::WebhookController webhooks{ hooks, auth };
    elola::ViewController views{ notes, auth, themes, note_tpl };

#if 0
    if (elola::seed_accounts()) {
        for (auto plan : { "free", "plus", "pro", "studio" }) {
            authc.seed_account(std::string{ "seed-" } + plan, "seed1234", plan);
        }
    }
#endif

    httplib::Server svr{};
    svr.set_payload_max_length(elola::kMaxBodyBytes);

    svr.set_logger([](const httplib::Request& req, const httplib::Response& res) {
        elola::info(req.method + " " + req.path + " -> " + std::to_string(res.status));
    });

    svr.set_mount_point("/static", "./static");

    svr.Get(R"(/)", [&](const httplib::Request& req, httplib::Response& res) {
        pages.handle_landing(req, res);
    });

    svr.Get(R"(/app)", [&](const httplib::Request& req, httplib::Response& res) {
        pages.handle_home(req, res);
    });

    svr.Get(R"(/login)", [&](const httplib::Request& req, httplib::Response& res) {
        pages.handle_login_page(req, res);
    });

    svr.Get(R"(/register)", [&](const httplib::Request& req, httplib::Response& res) {
        pages.handle_register_page(req, res);
    });

    svr.Post(R"(/register)", [&](const httplib::Request& req, httplib::Response& res) {
        authc.handle_register(req, res);
    });

    svr.Post(R"(/login)", [&](const httplib::Request& req, httplib::Response& res) {
        authc.handle_login(req, res);
    });

    svr.Post(R"(/logout)", [&](const httplib::Request& req, httplib::Response& res) {
        authc.handle_logout(req, res);
    });

    svr.Get(R"(/settings/appearance)", [&](const httplib::Request& req, httplib::Response& res) {
        pages.handle_appearance_page(req, res);
    });

    svr.Get(R"(/account)", [&](const httplib::Request& req, httplib::Response& res) {
        account.handle_account(req, res);
    });

    svr.Post(R"(/billing/plan)", [&](const httplib::Request& req, httplib::Response& res) {
        account.handle_billing_plan(req, res);
    });

    svr.Get(R"(/notes)", [&](const httplib::Request& req, httplib::Response& res) {
        notesc.handle_list_notes(req, res);
    });

    svr.Get(R"(/graph)", [&](const httplib::Request& req, httplib::Response& res) {
        notesc.handle_graph(req, res);
    });

    svr.Get(R"(/go)", [&](const httplib::Request& req, httplib::Response& res) {
        notesc.handle_go(req, res);
    });

    svr.Get(R"(/embed)", [&](const httplib::Request& req, httplib::Response& res) {
        themec.handle_embed(req, res);
    });

    svr.Get(R"(/webhooks/log)", [&](const httplib::Request& req, httplib::Response& res) {
        webhooks.handle_webhook_log(req, res);
    });

    svr.Post(R"(/notes)", [&](const httplib::Request& req, httplib::Response& res) {
        notesc.handle_create_note(req, res);
    });

    svr.Get(R"(/theme)", [&](const httplib::Request& req, httplib::Response& res) {
        themec.handle_get_theme(req, res);
    });

    svr.Patch(R"(/theme)", [&](const httplib::Request& req, httplib::Response& res) {
        themec.handle_patch_theme(req, res);
    });

    svr.Get(R"(/theme\.css)", [&](const httplib::Request& req, httplib::Response& res) {
        themec.handle_theme_css(req, res);
    });

    svr.Get(R"(/notes/:id)", [&](const httplib::Request& req, httplib::Response& res) {
        views.handle_note(req, res);
    });

    svr.Post(R"(/review)", [&](const httplib::Request& req, httplib::Response& res) {
        notesc.handle_review(req, res);
    });

    int port{ elola::listen_port() };
    elola::info("Backend listening on :" + std::to_string(port));
    svr.listen("0.0.0.0", port);
    return 0;
}
