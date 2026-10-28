#include <algorithm>

#include <httplib.h>

#include "config.hpp"
#include "controllers/theme_controller.hpp"
#include "middleware/security_headers.hpp"
#include "services/plans.hpp"
#include "services/studio.hpp"
#include "services/theme_compiler.hpp"
#include "util/json.hpp"
#include "util/session.hpp"

namespace elola {
void ThemeController::handle_get_theme(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "Authentication required");
        return;
    }

    auto p{ themes_.get(*user) };

    nlohmann::json out{};
    out["accent"] = p.accent;
    out["gutter"] = p.gutter;
    out["custom_css"] = p.custom_css;
    out["font_url"] = p.font_url;
    out["image_url"] = p.image_url;
    out["font_preset"] = p.font_preset;
    out["wrap"] = p.wrap;
    out["focus"] = p.focus;
    out["progress"] = p.progress;
    out["html_embed"] = p.html_embed;
    out["js_snippet"] = p.js_snippet;
    out["webhook_url"] = p.webhook_url;

    res.set_header("Cache-Control", "no-store");
    res.set_content(out.dump(), "application/json");
}

void ThemeController::handle_patch_theme(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "Authentication required");
        return;
    }

    auto body{ json_object(req) };
    if (!body) {
        json_error(res, 422, "Json body required");
        return;
    }

    auto prev{ themes_.get(*user) };
    BrandingPrefs next{ prev };
    auto get_or = [&](const char* k, const std::string& dflt) {
        auto it = body->find(k);
        return (it != body->end() && it->is_string()) ? it->get<std::string>() : dflt;
    };
    auto get_bool = [&](const char* k, bool dflt) {
        auto it = body->find(k);
        return (it != body->end() && it->is_boolean()) ? it->get<bool>() : dflt;
    };

    next.accent = get_or("accent", prev.accent);
    next.gutter = get_or("gutter", prev.gutter);
    next.custom_css = get_or("custom_css", prev.custom_css);
    next.font_url = get_or("font_url", prev.font_url);
    next.image_url = get_or("image_url", prev.image_url);
    next.font_preset = get_or("font_preset", prev.font_preset);
    next.wrap = get_bool("wrap", prev.wrap);
    next.focus = get_bool("focus", prev.focus);
    next.progress = get_bool("progress", prev.progress);
    next.html_embed = get_or("html_embed", prev.html_embed);
    next.js_snippet = get_or("js_snippet", prev.js_snippet);
    next.webhook_url = get_or("webhook_url", prev.webhook_url);

    if (
        next.accent.size() + next.gutter.size() + next.custom_css.size()
            + next.font_url.size() + next.image_url.size() + next.html_embed.size()
            + next.js_snippet.size() + next.webhook_url.size() > kMaxThemeBytes
    ) {
        json_error(res, 422, "theme too large");
        return;
    }

    auto reject = [&] { json_error(res, 422, "invalid theme value"); };

    if (!is_hex6(next.accent) || !is_hex6(next.gutter)) {
        reject();
        return;
    }

    bool preset_ok{ next.font_preset.empty() || next.font_preset == "serif"
        || next.font_preset == "sans" || next.font_preset == "mono" };
    if (!preset_ok || !css_ok(next.custom_css)) {
        reject();
        return;
    }

    if (
        (!next.font_url.empty() && !url_ok(next.font_url))
        || (!next.image_url.empty() && !is_image_url(next.image_url))
        || (!next.webhook_url.empty() && !is_webhook_url(next.webhook_url))
    ) {
        reject();
        return;
    }

    auto const& caps{ plan_or_default(auth_.plan_for(*user)).caps };
    auto has_cap = [&](std::string_view c) {
        return std::ranges::find(caps, c) != caps.end();
    };
    auto touches = [&](const char* k) { return body->find(k) != body->end(); };
    bool upgrade{ false };
    upgrade |= touches("accent") && !has_cap("accent-themes");
    upgrade |= touches("font_preset") && !has_cap("font-presets");
    upgrade |= touches("wrap") && !has_cap("code-wrap");
    upgrade |= touches("focus") && !has_cap("focus-mode");
    upgrade |= touches("progress") && !has_cap("reading-progress");
    upgrade |= (!next.custom_css.empty() && !has_cap("css-snippets"));
    upgrade |= (!next.font_url.empty() && !has_cap("custom-fonts"));
    upgrade |= (!next.image_url.empty() && !has_cap("backgrounds"));
    upgrade |= (!next.html_embed.empty() && !has_cap("html-embeds"));
    upgrade |= (!next.js_snippet.empty() && !has_cap("js-snippets"));
    upgrade |= (!next.webhook_url.empty() && !has_cap("remote-webhooks"));
    if (upgrade) {
        json_error(res, 402, "plan upgrade required");
        return;
    }

    themes_.set(*user, std::move(next));

    nlohmann::json out;
    out["ok"] = true;
    res.set_content(out.dump(), "application/json");
}

void ThemeController::handle_theme_css(const httplib::Request& req, httplib::Response& res)
{
    std::string user{};
    if (auto s{ session_user(auth_, req) }) {
        user = *s;
    }

    std::string css{ compile_theme(themes_.get(user)) };

    apply_security_headers(res);
    res.set_header("Content-Type", "text/css; charset=utf-8");
    res.set_header("Cache-Control", "no-store");
    res.set_content(css, "text/css");
}

void ThemeController::handle_embed(const httplib::Request& req, httplib::Response& res)
{
    BrandingPrefs prefs{};
    if (auto user{ session_user(auth_, req) }) {
        prefs = themes_.get(*user);
    }

    std::string doc{ "<!doctype html><meta charset=\"utf-8\">"
        "<meta name=\"color-scheme\" content=\"dark light\">"
        "<style>html,body{margin:0;padding:0;background:Canvas;"
        "color:CanvasText;font:inherit}</style>" };
    if (!prefs.html_embed.empty()) {
        doc += sanitize_embed(prefs.html_embed);
    }

    if (!prefs.js_snippet.empty()) {
        doc += "<script>";
        doc += prefs.js_snippet;
        doc += "</script>";
    }

    res.set_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; connect-src https:; frame-ancestors 'self'");
    res.set_header("Cache-Control", "no-store");
    res.set_header("X-Content-Type-Options", "nosniff");
    res.set_header("Content-Type", "text/html; charset=utf-8");
    res.set_content(doc, "text/html");
}
}
