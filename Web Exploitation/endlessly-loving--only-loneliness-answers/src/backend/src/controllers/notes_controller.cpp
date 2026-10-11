#include <algorithm>
#include <cctype>
#include <unordered_map>

#include <httplib.h>

#include "controllers/notes_controller.hpp"
#include "services/markdown.hpp"
#include "util/json.hpp"
#include "util/session.hpp"

namespace elola {
namespace {
constexpr int kDwellMinMs = 500;
constexpr int kDwellMaxMs = 1000;
constexpr int kWordsPerMs = 20;

bool parse_note_id(const nlohmann::json& body, std::string& out)
{
    if (!body.is_object()) {
        return false;
    }

    auto it{ body.find("noteId") };
    if (it == body.end() || !it->is_string()) {
        it = body.find("note_id");
    }

    if (it == body.end() || !it->is_string()) {
        return false;
    }

    out = it->get<std::string>();
    return !out.empty();
}

bool is_digits(const std::string& s)
{
    return !s.empty() && std::ranges::all_of(s, [](unsigned char c) {
        return std::isdigit(c) != 0;
    });
}

// A `Title` or `Title#N` reference. pick==0 means "first note with that title".
struct TitleRef {
    std::string base;
    std::size_t pick{ 0 };
};

TitleRef parse_title_ref(const std::string& title)
{
    TitleRef ref{ title, 0 };

    auto hash{ title.rfind('#') };
    if (hash == std::string::npos) {
        return ref;
    }

    try {
        auto pick{ static_cast<std::size_t>(std::stoul(title.substr(hash + 1))) };
        if (pick > 0) {
            ref.base = title.substr(0, hash);
            ref.pick = pick;
        }
    } catch (const std::exception&) {
        // Not a numeric suffix; treat the whole string as the title.
    }

    return ref;
}

httplib::Result call_bot(
    const std::string& bot_url,
    const std::string& note_id,
    int dwell_ms,
    const std::string& user_token,
    const std::string& user_key
) {
    httplib::Client cli{ bot_url };
    cli.set_connection_timeout(1, 0);
    cli.set_read_timeout(60, 0);

    nlohmann::json payload{};
    payload["noteId"] = note_id;
    payload["dwellMs"] = dwell_ms;
    payload["userToken"] = user_token;
    payload["userKey"] = user_key;

    return cli.Post("/estimate", payload.dump(), "application/json");
}

int dwell_for(const std::string& markdown)
{
    int words{ 0 };
    bool in_word{ false };
    for (char c : markdown) {
        bool w{ std::isspace(static_cast<unsigned char>(c)) == 0 };
        if (w && !in_word) {
            ++words;
        }

        in_word = w;
    }

    int ms = words * kWordsPerMs;
    return std::clamp(ms, kDwellMinMs, kDwellMaxMs);
}
}

void NotesController::handle_list_notes(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "Authentication required");
        return;
    }

    nlohmann::json out = nlohmann::json::array();
    for (auto const& n : notes_.list_for(*user)) {
        nlohmann::json e{};
        e["id"] = n.id;
        e["title"] = n.title;
        out.push_back(std::move(e));
    }

    res.set_content(out.dump(), "application/json");
}

void NotesController::handle_graph(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "Authentication required");
        return;
    }

    auto mine{ notes_.list_for(*user) };

    // Duplicate titles are disambiguated with a "#N" hash (roadmap, roadmap#2).
    std::unordered_map<std::string, std::vector<std::string>> ids_by_title{};
    std::unordered_map<std::string, std::string> alias_of{};
    for (auto const& n : mine) {
        auto& ids{ ids_by_title[n.title] };
        ids.push_back(n.id);
        alias_of[n.id] = ids.size() == 1
            ? n.title
            : n.title + "#" + std::to_string(ids.size());
    }

    // Resolve a wikilink target. "Title" -> first note; if that first note is
    // the linking note itself, fall through to the next (hashed) one. "Title#N"
    // picks the Nth note with that title directly.
    auto resolve = [&](const std::string& target, const std::string& from) -> std::string {
        auto ref{ parse_title_ref(target) };

        auto it{ ids_by_title.find(ref.base) };
        if (it == ids_by_title.end()) {
            return {};
        }

        auto const& ids{ it->second };
        if (ref.pick > 0 && ref.pick <= ids.size()) {
            return ids[ref.pick - 1];
        }

        std::string chosen{ ids.front() };
        if (chosen == from && ids.size() > 1) {
            chosen = ids[1];
        }

        return chosen;
    };

    nlohmann::json nodes = nlohmann::json::array();
    nlohmann::json edges = nlohmann::json::array();
    for (auto const& n : mine) {
        nlohmann::json e{};
        e["id"] = n.id;
        e["title"] = n.title;
        e["alias"] = alias_of[n.id];
        nodes.push_back(std::move(e));
        for (auto const& t : note_links(n.markdown)) {
            auto to{ resolve(t, n.id) };
            if (!to.empty() && to != n.id) {
                nlohmann::json e2{};
                e2["from"] = n.id;
                e2["to"] = to;
                edges.push_back(std::move(e2));
            }
        }
    }

    nlohmann::json out{};
    out["nodes"] = std::move(nodes);
    out["edges"] = std::move(edges);
    res.set_content(out.dump(), "application/json");
}

void NotesController::handle_go(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        res.status = 302;
        res.set_header("Location", "/login");
        return;
    }

    auto ref{ parse_title_ref(req.get_param_value("title")) };

    std::string found{};
    std::size_t seen{ 0 };
    for (auto const& n : notes_.list_for(*user)) {
        if (n.title != ref.base) {
            continue;
        }

        ++seen;
        if (ref.pick == 0 || seen == ref.pick) {
            found = n.id;
            break;
        }
    }

    if (found.empty()) {
        res.status = 302;
        res.set_header("Location", "/app");
        return;
    }

    res.status = 302;
    res.set_header("Location", "/notes/" + found);
}

void NotesController::handle_create_note(const httplib::Request& req, httplib::Response& res)
{
    auto user{ session_user(auth_, req) };
    if (!user) {
        json_error(res, 401, "Authentication required");
        return;
    }

    nlohmann::json body = json_object(req).value_or(nlohmann::json::object());

    std::string title{ "untitled" };
    std::string markdown{};
    if (auto it = body.find("title"); it != body.end() && it->is_string() && !it->get<std::string>().empty()) {
        title = it->get<std::string>();
    }

    if (auto mit = body.find("markdown"); mit != body.end() && mit->is_string()) {
        markdown = mit->get<std::string>();
    }

    if (markdown.empty()) {
        json_error(res, 422, "markdown required");
        return;
    }

    auto n{ notes_.create_note(title, markdown, *user) };

    if (auto prefs{ themes_.get(*user) }; !prefs.webhook_url.empty()) {
        nlohmann::json ev;
        ev["event"] = "note.created";
        ev["noteId"] = n.id;
        ev["title"] = n.title;
        ev["endpoint"] = prefs.webhook_url;
        hooks_.record(*user, std::move(ev));
    }

    nlohmann::json out;
    out["id"] = n.id;
    res.set_content(out.dump(), "application/json");
}

void NotesController::handle_review(const httplib::Request& req, httplib::Response& res)
{
    auto token{ session_token(req) };
    auto user{ token ? auth_.user_for(*token) : std::nullopt };
    if (!user) {
        json_error(res, 401, "Auth required");
        return;
    }

    nlohmann::json body = json_object(req).value_or(nlohmann::json::object());
    std::string note_id{};

    if (!parse_note_id(body, note_id)) {
        json_error(res, 422, "Required note_id");
        return;
    }

    if (!is_digits(note_id)) {
        json_error(res, 422, "Invalid note id");
        return;
    }

    auto note{ notes_.get(note_id) };
    if (!note) {
        json_error(res, 404, "No such note");
        return;
    }

    auto r{ call_bot(bot_url_, note_id, dwell_for(note->markdown), *token, *user) };
    if (!r) {
        json_error(res, 502, "Render backend unavailable");
        return;
    }

    res.status = r->status;
    res.set_content(r->body, "application/json");
}
}
