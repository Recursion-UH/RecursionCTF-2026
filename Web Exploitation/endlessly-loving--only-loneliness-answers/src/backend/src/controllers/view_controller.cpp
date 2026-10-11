#include <httplib.h>

#include "controllers/view_controller.hpp"
#include "services/markdown.hpp"
#include "util/session.hpp"
#include "views/templates.hpp"

namespace elola {
std::string ViewController::embed_for(const httplib::Request& req) const
{
    auto token{ session_token(req) };
    if (!token) {
        return {};
    }

    auto user{ auth_.user_for(*token) };
    if (!user) {
        return {};
    }

    auto prefs{ themes_.get(*user) };
    if (prefs.html_embed.empty() && prefs.js_snippet.empty()) {
        return {};
    }

    return "<iframe class=\"embed-frame\" title=\"Studio embed\" sandbox=\"allow-scripts\" loading=\"lazy\" src=\"/embed\"></iframe>";
}

void ViewController::handle_note(const httplib::Request& req, httplib::Response& res)
{
    auto id{ req.path_params.at("id") };
    if (id == kPrivateNoteId && req.get_header_value("X-Bot-Token") != bot_token_) {
        res.status = 403;
        res.set_content(R"(<!doctype html><h1>403</h1>)", "text/html");
        return;
    }

    auto note{ notes_.get(id) };
    if (!note) {
        res.status = 404;
        res.set_content(R"(<!doctype html><h1>404</h1>)", "text/html");
        return;
    }

    apply_security_headers(res);
    res.set_header("Content-Type", "text/html; charset=utf-8");
    res.set_content(
        fill_template(
            note_tpl_,
            {
                {"TITLE", html_escape(note->title)},
                {"NOTE_ID", note->id},
                {"BODY", render_markdown(note->markdown)},
                {"EMBED", embed_for(req)},
            }
        ),
        "text/html"
    );
}
}
